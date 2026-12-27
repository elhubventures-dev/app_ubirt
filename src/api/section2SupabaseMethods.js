import { getDataClient } from "@/lib/supabaseClient";
import { getApiUrl } from "@/lib/apiBase";
import { getAccessToken } from "@/lib/authToken";
import { uploadMediaFile } from "@/api/storage";
import { rankForYouFeed } from "@/lib/feedRanking";

const LOCAL_FEEDBACK_KEY = "ubirt.feed.feedback.v1";

function loadLocalFeedback() {
  try {
    const raw = localStorage.getItem(LOCAL_FEEDBACK_KEY);
    return raw ? JSON.parse(raw) : { notInterestedPostIds: [], notInterestedCreators: [], dislikedTags: [], watchCompletionByTag: {} };
  } catch {
    return { notInterestedPostIds: [], notInterestedCreators: [], dislikedTags: [], watchCompletionByTag: {} };
  }
}

function saveLocalFeedback(fb) {
  try {
    localStorage.setItem(LOCAL_FEEDBACK_KEY, JSON.stringify(fb));
  } catch {
    // ignore
  }
}

export function createSection2SupabaseMethods({ getUserId }) {
  return {
    // --- Personalized Feed Ranking & Feedback ---
    async rankPostsForUser(posts) {
      const fb = loadLocalFeedback();
      const likedTags = new Map();
      for (const p of posts) {
        if (p.liked) {
          for (const t of p.tags ?? []) {
            const key = String(t).replace(/^#/, "").toLowerCase();
            likedTags.set(key, (likedTags.get(key) ?? 0) + 1);
          }
        }
      }
      const promotedPostIds = new Set();
      let unlockedIds = new Set();
      let followedSet = new Set();
      try {
        const userId = await getUserId();
        const supabase = getDataClient();
        const [{ data: unlocks }, { data: follows }, { data: promos }] = await Promise.all([
          supabase.from("post_unlocks").select("post_id").eq("user_id", userId),
          supabase.from("follows").select("following_id").eq("follower_id", userId),
          supabase.from("post_promotions").select("post_id").eq("status", "active"),
        ]);
        unlockedIds = new Set((unlocks ?? []).map((u) => u.post_id));
        followedSet = new Set((follows ?? []).map((f) => f.following_id));
        for (const pr of promos ?? []) promotedPostIds.add(pr.post_id);
      } catch {
        // graceful fallback if tables don't exist yet
      }

      const ranked = rankForYouFeed(posts, {
        followedSet,
        notInterestedPostIds: new Set(fb.notInterestedPostIds),
        notInterestedCreators: new Set(fb.notInterestedCreators),
        dislikedTags: new Set(fb.dislikedTags),
        likedTags,
        watchCompletionByTag: new Map(Object.entries(fb.watchCompletionByTag || {})),
        promotedPostIds,
      });

      return ranked.map((p) => ({
        ...p,
        ppvUnlocked: !p.ppvPriceCoins || unlockedIds.has(p.id),
      }));
    },

    async markPostNotInterested(post) {
      const fb = loadLocalFeedback();
      if (post?.id && !fb.notInterestedPostIds.includes(post.id)) {
        fb.notInterestedPostIds.push(post.id);
      }
      const creatorKey = String(post?.username || post?.author || "").toLowerCase();
      if (creatorKey && !fb.notInterestedCreators.includes(creatorKey)) {
        fb.notInterestedCreators.push(creatorKey);
      }
      for (const tag of post?.tags ?? []) {
        const clean = String(tag).replace(/^#/, "").toLowerCase();
        if (clean && !fb.dislikedTags.includes(clean)) fb.dislikedTags.push(clean);
      }
      saveLocalFeedback(fb);

      try {
        const userId = await getUserId();
        const supabase = getDataClient();
        await supabase.from("user_feed_feedback").insert({
          user_id: userId,
          post_id: post?.id ?? null,
          creator_id: post?.userId ?? null,
          feedback_type: "not_interested",
          tags: post?.tags ?? [],
        });
      } catch {
        // non-fatal if migration 037 hasn't run
      }
      return true;
    },

    async recordWatchCompletion(post, ratio = 1) {
      const clamped = Math.max(0, Math.min(1, Number(ratio) || 0));
      const fb = loadLocalFeedback();
      for (const tag of post?.tags ?? []) {
        const clean = String(tag).replace(/^#/, "").toLowerCase();
        if (!clean) continue;
        const prev = Number(fb.watchCompletionByTag?.[clean] ?? 0.5);
        fb.watchCompletionByTag[clean] = Number((prev * 0.7 + clamped * 0.3).toFixed(2));
      }
      saveLocalFeedback(fb);
      try {
        const userId = await getUserId();
        const supabase = getDataClient();
        await supabase.from("user_feed_feedback").insert({
          user_id: userId,
          post_id: post?.id ?? null,
          creator_id: post?.userId ?? null,
          feedback_type: "watch_complete",
          watch_ratio: clamped,
          tags: post?.tags ?? [],
        });
      } catch {
        // non-fatal
      }
      return true;
    },

    // --- 24-Hour Stories ---
    async getStories() {
      const supabase = getDataClient();
      const userId = await getUserId().catch(() => null);
      const { data, error } = await supabase
        .from("stories")
        .select("*, profiles:user_id (id, username, display_name, avatar_url)")
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) return [];

      const storyIds = (data ?? []).map((s) => s.id);
      let viewsByStory = {};
      let reactionsByStory = {};
      if (storyIds.length) {
        const [{ data: views }, { data: reactions }] = await Promise.all([
          supabase.from("story_views").select("story_id, viewer_id, viewed_at, profiles:viewer_id (username, display_name)").in("story_id", storyIds),
          supabase.from("story_reactions").select("id, story_id, user_id, emoji, profiles:user_id (username)").in("story_id", storyIds),
        ]);
        for (const v of views ?? []) {
          viewsByStory[v.story_id] = [
            ...(viewsByStory[v.story_id] ?? []),
            { id: `${v.story_id}-${v.viewer_id}`, viewerId: v.viewer_id, username: v.profiles?.username ?? "user", name: v.profiles?.display_name ?? v.profiles?.username ?? "User", viewedAt: v.viewed_at },
          ];
        }
        for (const r of reactions ?? []) {
          reactionsByStory[r.story_id] = [
            ...(reactionsByStory[r.story_id] ?? []),
            { id: r.id, username: r.profiles?.username ?? "user", emoji: r.emoji },
          ];
        }
      }

      return (data ?? []).map((s) => {
        const views = viewsByStory[s.id] ?? [];
        return {
          id: s.id,
          userId: s.user_id,
          author: s.profiles?.display_name || s.profiles?.username || "Creator",
          username: s.profiles?.username || "creator",
          avatar: s.profiles?.avatar_url || null,
          mediaUrl: s.media_url,
          mediaType: s.media_type || "image",
          caption: s.caption || "",
          backgroundColor: s.background_color || null,
          createdAt: s.created_at,
          expiresAt: s.expires_at,
          views,
          reactions: reactionsByStory[s.id] ?? [],
          viewedByMe: Boolean(userId && views.some((v) => v.viewerId === userId)),
        };
      });
    },

    async createStory({ file, caption = "", backgroundColor = null }) {
      const userId = await getUserId();
      const supabase = getDataClient();
      const uploaded = await uploadMediaFile(file, userId);
      const { data, error } = await supabase
        .from("stories")
        .insert({
          user_id: userId,
          media_url: uploaded.publicUrl,
          media_type: uploaded.mediaType,
          caption: caption.trim() || null,
          background_color: backgroundColor,
        })
        .select("*")
        .single();
      if (error) throw error;
      return data;
    },

    async viewStory(storyId) {
      try {
        const userId = await getUserId();
        const supabase = getDataClient();
        await supabase.from("story_views").upsert(
          { story_id: storyId, viewer_id: userId },
          { onConflict: "story_id,viewer_id", ignoreDuplicates: true }
        );
      } catch {
        // non-fatal
      }
      return true;
    },

    async reactStory(storyId, emoji) {
      const userId = await getUserId();
      const supabase = getDataClient();
      const { error } = await supabase.from("story_reactions").insert({
        story_id: storyId,
        user_id: userId,
        emoji,
      });
      if (error) throw error;
      return true;
    },

    async replyToStory(story, text) {
      const conv = await this.startConversation(story.userId);
      await this.sendMessage(conv.id, `Replied to your story: ${text}`);
      return { sent: true, conversationId: conv.id };
    },

    // --- Co-Author Invites ---
    async getCoAuthorInvites() {
      try {
        const userId = await getUserId();
        const supabase = getDataClient();
        const { data, error } = await supabase
          .from("posts")
          .select("id, caption, co_author_status, created_at, profiles:user_id (username, display_name)")
          .eq("co_author_id", userId)
          .order("created_at", { ascending: false })
          .limit(30);
        if (error) return [];
        return (data ?? []).map((p) => ({
          id: p.id,
          postId: p.id,
          postTitle: p.caption || "Untitled post",
          fromUsername: p.profiles?.username || "creator",
          fromName: p.profiles?.display_name || p.profiles?.username || "Creator",
          status: p.co_author_status || "pending",
          createdAt: p.created_at,
        }));
      } catch {
        return [];
      }
    },

    async respondCoAuthorInvite(postId, status) {
      const userId = await getUserId();
      const supabase = getDataClient();
      const { error } = await supabase
        .from("posts")
        .update({ co_author_status: status })
        .eq("id", postId)
        .eq("co_author_id", userId);
      if (error) throw error;
      return { id: postId, status };
    },

    // --- Live Rooms & Audio Spaces ---
    async getLiveRooms() {
      try {
        const supabase = getDataClient();
        const { data, error } = await supabase
          .from("live_rooms")
          .select("*, host:host_id (id, username, display_name, avatar_url)")
          .eq("status", "live")
          .order("started_at", { ascending: false });
        if (error) return [];
        return (data ?? []).map((r) => ({
          id: r.id,
          hostId: r.host_id,
          hostName: r.host?.display_name || r.host?.username || "Host",
          hostUsername: r.host?.username || "host",
          hostAvatar: r.host?.avatar_url || null,
          title: r.title,
          mode: r.mode,
          category: r.category,
          status: r.status,
          dailyRoomUrl: r.daily_room_url,
          viewerCount: r.viewer_count ?? 1,
          totalGiftsCoins: r.total_gifts_coins ?? 0,
          startedAt: r.started_at,
        }));
      } catch {
        return [];
      }
    },

    async getLiveRoom(roomId) {
      const supabase = getDataClient();
      const { data: r, error } = await supabase
        .from("live_rooms")
        .select("*, host:host_id (id, username, display_name, avatar_url)")
        .eq("id", roomId)
        .maybeSingle();
      if (error || !r) return null;

      const [{ data: msgs }, { data: reqs }] = await Promise.all([
        supabase
          .from("live_messages")
          .select("*, sender:user_id (username, display_name)")
          .eq("room_id", roomId)
          .order("created_at", { ascending: true })
          .limit(100),
        supabase
          .from("live_cohost_requests")
          .select("*, requester:user_id (username, display_name)")
          .eq("room_id", roomId)
          .order("created_at", { ascending: true }),
      ]);

      return {
        id: r.id,
        hostId: r.host_id,
        hostName: r.host?.display_name || r.host?.username || "Host",
        hostUsername: r.host?.username || "host",
        hostAvatar: r.host?.avatar_url || null,
        title: r.title,
        mode: r.mode,
        category: r.category,
        status: r.status,
        dailyRoomUrl: r.daily_room_url,
        viewerCount: r.viewer_count ?? 1,
        totalGiftsCoins: r.total_gifts_coins ?? 0,
        startedAt: r.started_at,
        messages: (msgs ?? []).map((m) => ({
          id: m.id,
          username: m.sender?.username || "user",
          name: m.sender?.display_name || m.sender?.username || "Viewer",
          text: m.text,
          giftCoins: m.gift_coins ?? 0,
          giftName: m.gift_name ?? null,
          createdAt: m.created_at,
        })),
        cohostRequests: (reqs ?? []).map((q) => ({
          id: q.id,
          userId: q.user_id,
          username: q.requester?.username || "user",
          name: q.requester?.display_name || q.requester?.username || "Viewer",
          status: q.status,
        })),
        speakers: [
          { id: r.host_id, username: r.host?.username || "host", name: r.host?.display_name || "Host", role: "host", muted: false },
          ...(reqs ?? [])
            .filter((q) => q.status === "accepted")
            .map((q) => ({ id: q.user_id, username: q.requester?.username || "user", name: q.requester?.display_name || "Speaker", role: "speaker", muted: false })),
        ],
      };
    },

    async createLiveRoom({ title, mode = "video", category = "General" }) {
      const token = await getAccessToken();
      if (token) {
        const res = await fetch(getApiUrl("/api/calls/live-start"), {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ title, mode, category }),
        });
        if (res.ok) {
          const json = await res.json();
          return { ...json.room, dailyToken: json.token };
        }
      }
      const userId = await getUserId();
      const supabase = getDataClient();
      const { data, error } = await supabase
        .from("live_rooms")
        .insert({ host_id: userId, title, mode, category, status: "live" })
        .select("*")
        .single();
      if (error) throw error;
      return data;
    },

    async sendLiveMessage(roomId, { text, giftCoins = 0, giftName = null }) {
      const userId = await getUserId();
      const supabase = getDataClient();
      const { data, error } = await supabase
        .from("live_messages")
        .insert({ room_id: roomId, user_id: userId, text, gift_coins: giftCoins, gift_name: giftName })
        .select("*")
        .single();
      if (error) throw error;
      return data;
    },

    async requestLiveCohost(roomId) {
      const userId = await getUserId();
      const supabase = getDataClient();
      const { error } = await supabase
        .from("live_cohost_requests")
        .upsert({ room_id: roomId, user_id: userId, status: "pending" }, { onConflict: "room_id,user_id" });
      if (error) throw error;
      return true;
    },

    async respondLiveCohost(roomId, requestId, status) {
      const supabase = getDataClient();
      const { error } = await supabase
        .from("live_cohost_requests")
        .update({ status })
        .eq("id", requestId)
        .eq("room_id", roomId);
      if (error) throw error;
      return true;
    },

    async endLiveRoom(roomId) {
      const token = await getAccessToken();
      if (token) {
        await fetch(getApiUrl("/api/calls/live-end"), {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ roomId }),
        }).catch(() => {});
      }
      const userId = await getUserId();
      const supabase = getDataClient();
      await supabase.from("live_rooms").update({ status: "ended", ended_at: new Date().toISOString() }).eq("id", roomId).eq("host_id", userId);
      return true;
    },

    // --- Richer Messaging: Edit, Forward, Locked DM Media, Call Logs ---
    async editMessage(_chatId, messageId, newText) {
      const userId = await getUserId();
      const supabase = getDataClient();
      const { data, error } = await supabase
        .from("messages")
        .update({ content: newText.trim(), edited_at: new Date().toISOString() })
        .eq("id", messageId)
        .eq("sender_id", userId)
        .select("*")
        .single();
      if (error) throw error;
      return data;
    },

    async forwardMessage(targetChatId, sourceMessage) {
      return this.sendMessage(
        targetChatId,
        sourceMessage.text || "Forwarded message",
        sourceMessage.mediaUrl
          ? {
              type: sourceMessage.mediaType || "file",
              existingUrl: sourceMessage.mediaUrl,
              fileName: sourceMessage.fileName,
              fileSize: sourceMessage.fileSize,
            }
          : null,
        { forwardedFromId: sourceMessage.id }
      );
    },

    async logCallMessage(chatId, { callType = "audio", status = "completed", durationSec = 0 }) {
      const label =
        status === "missed"
          ? `Missed ${callType} call`
          : status === "declined"
          ? `Declined ${callType} call`
          : `${callType === "video" ? "Video" : "Audio"} call${durationSec ? ` · ${Math.max(1, Math.round(durationSec / 60))}m` : ""}`;
      return this.sendMessage(chatId, label, null, {
        isCallLog: true,
        callMeta: { callType, status, durationSec },
      });
    },

    async unlockPpvMessage(_chatId, messageId) {
      const supabase = getDataClient();
      const { data, error } = await supabase.rpc("unlock_ppv_message", { p_message_id: messageId });
      if (error) throw error;
      return data;
    },

    // --- PPV Posts & Paid 1:1 Calls ---
    async unlockPpvPost(postId) {
      const supabase = getDataClient();
      const { data, error } = await supabase.rpc("unlock_ppv_post", { p_post_id: postId });
      if (error) throw error;
      return data;
    },

    async bookPaidCallSession({ creatorId, coins, callType = "video" }) {
      const supabase = getDataClient();
      const { data, error } = await supabase.rpc("book_paid_call_session", {
        p_creator_id: creatorId,
        p_coins: coins,
        p_call_type: callType,
      });
      if (error) throw error;
      return data;
    },

    // --- Creator Verification & Automated Admin Payouts ---
    async getMyVerificationRequest() {
      try {
        const userId = await getUserId();
        const supabase = getDataClient();
        const { data } = await supabase
          .from("verification_requests")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        return data
          ? {
              id: data.id,
              fullName: data.full_name,
              category: data.category,
              portfolioUrl: data.portfolio_url,
              notes: data.notes,
              status: data.status,
              reviewerNote: data.reviewer_note,
              createdAt: data.created_at,
            }
          : null;
      } catch {
        return null;
      }
    },

    async submitVerificationRequest({ fullName, category, portfolioUrl, notes }) {
      const userId = await getUserId();
      const supabase = getDataClient();
      const { data, error } = await supabase
        .from("verification_requests")
        .insert({
          user_id: userId,
          full_name: fullName.trim(),
          category: category.trim() || "Creator",
          portfolio_url: portfolioUrl.trim() || null,
          notes: notes.trim() || null,
        })
        .select("*")
        .single();
      if (error) throw error;
      return data;
    },

    async getVerificationRequests(status = "pending") {
      try {
        const supabase = getDataClient();
        let query = supabase
          .from("verification_requests")
          .select("*, applicant:user_id (username, display_name)")
          .order("created_at", { ascending: false })
          .limit(100);
        if (status !== "all") query = query.eq("status", status);
        const { data, error } = await query;
        if (error) return [];
        return (data ?? []).map((r) => ({
          id: r.id,
          userId: r.user_id,
          username: r.applicant?.username || "user",
          fullName: r.full_name,
          category: r.category,
          portfolioUrl: r.portfolio_url,
          notes: r.notes,
          status: r.status,
          reviewerNote: r.reviewer_note,
          createdAt: r.created_at,
        }));
      } catch {
        return [];
      }
    },

    async reviewVerificationRequest(requestId, { status, note = "" }) {
      const supabase = getDataClient();
      const { data, error } = await supabase.rpc("review_verification_request", {
        p_request_id: requestId,
        p_status: status,
        p_note: note || null,
      });
      if (error) throw error;
      return data;
    },

    async getAdminWithdrawals(status = "pending") {
      try {
        const supabase = getDataClient();
        let query = supabase
          .from("withdrawal_requests")
          .select("*, requester:user_id (username, display_name)")
          .order("created_at", { ascending: false })
          .limit(100);
        if (status !== "all") query = query.eq("status", status);
        const { data, error } = await query;
        if (error) return [];
        return (data ?? []).map((w) => ({
          id: w.id,
          userId: w.user_id,
          username: w.requester?.username || "creator",
          accountName: w.account_name || w.requester?.display_name || "Creator",
          amount: w.amount || w.gift_coins || 0,
          amountNgn: w.amount_ngn || (w.amount || w.gift_coins || 0) * 10,
          payoutMethod: w.payout_method || "bank_transfer",
          bankCode: w.bank_code || w.payout_details?.bankCode || "",
          accountNumber: w.account_number || w.payout_details?.accountNumber || "",
          status: w.status,
          provider: w.provider || null,
          providerReference: w.provider_reference || null,
          paidAt: w.paid_at || null,
          createdAt: w.created_at,
        }));
      } catch {
        return [];
      }
    },

    async disburseWithdrawal(withdrawalId, { action = "approve", provider = "paystack", bankCode, accountNumber, accountName, reference } = {}) {
      const token = await getAccessToken();
      if (!token) throw new Error("Not authenticated");
      const res = await fetch(getApiUrl("/api/payments/payout"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ withdrawalId, action, provider, bankCode, accountNumber, accountName, reference }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Payout request failed");
      return json;
    },

    // --- Multi-Thread AI Co-Pilot with SSE Streaming ---
    async getAiThreads() {
      try {
        const userId = await getUserId();
        const supabase = getDataClient();
        const { data, error } = await supabase
          .from("ai_threads")
          .select("*")
          .eq("user_id", userId)
          .order("updated_at", { ascending: false });
        if (error || !data?.length) {
          return [{ id: "default", title: "Creator Co-Pilot", updatedAt: new Date().toISOString() }];
        }
        return data.map((t) => ({ id: t.id, title: t.title, updatedAt: t.updated_at }));
      } catch {
        return [{ id: "default", title: "Creator Co-Pilot", updatedAt: new Date().toISOString() }];
      }
    },

    async getAiThreadMessages(threadId) {
      if (!threadId || threadId === "default") return this.getAiMessages();
      try {
        const supabase = getDataClient();
        const { data, error } = await supabase
          .from("ai_messages")
          .select("*")
          .eq("thread_id", threadId)
          .order("created_at", { ascending: true });
        if (error) return this.getAiMessages();
        return (data ?? []).map((m) => ({ id: m.id, role: m.role, text: m.text }));
      } catch {
        return this.getAiMessages();
      }
    },

    async createAiThread(title = "New Creator Chat") {
      try {
        const userId = await getUserId();
        const supabase = getDataClient();
        const { data, error } = await supabase
          .from("ai_threads")
          .insert({ user_id: userId, title })
          .select("*")
          .single();
        if (error) throw error;
        return { id: data.id, title: data.title, updatedAt: data.updated_at };
      } catch {
        return { id: `local-${Date.now()}`, title, updatedAt: new Date().toISOString() };
      }
    },

    async renameAiThread(threadId, title) {
      if (!threadId || threadId === "default") return this.renameAiConversation(title);
      const supabase = getDataClient();
      await supabase.from("ai_threads").update({ title }).eq("id", threadId);
      return true;
    },

    async deleteAiThread(threadId) {
      if (!threadId || threadId === "default") return this.clearAiConversation();
      const supabase = getDataClient();
      await supabase.from("ai_threads").delete().eq("id", threadId);
      return true;
    },

    async askAiInThread(threadId, prompt, { creatorContext = null, history = [], onChunk = null } = {}) {
      const token = await getAccessToken().catch(() => null);
      let assistantText = "";

      try {
        const res = await fetch(getApiUrl("/api/ai/chat"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ prompt, history, creatorContext, stream: Boolean(onChunk) }),
        });

        if (res.ok && onChunk && res.headers.get("content-type")?.includes("text/event-stream") && res.body) {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() || "";
            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith("data:")) continue;
              const payload = trimmed.slice(5).trim();
              if (payload === "[DONE]") continue;
              try {
                const parsed = JSON.parse(payload);
                if (parsed.delta) {
                  assistantText += parsed.delta;
                  onChunk(assistantText);
                }
              } catch {
                // ignore
              }
            }
          }
        } else if (res.ok) {
          const json = await res.json();
          assistantText = json.reply || "";
          if (onChunk && assistantText) onChunk(assistantText);
        }
      } catch {
        // fallback below
      }

      if (!assistantText) {
        assistantText = creatorContext
          ? `Tailored growth tip (${creatorContext.followers ?? 0} followers, ${creatorContext.views ?? 0} views) for "${prompt}": Lead with your strongest visual hook in the first 2 seconds, add on-screen captions, and cross-promote with a co-author.`
          : `Draft plan for "${prompt}": Start with a bold visual hook, keep pacing tight under 20s, and end with a clear prompt for comments or Duets.`;
        if (onChunk) onChunk(assistantText);
      }

      // Persist messages in ai_messages
      const userMsg = { id: `u-${Date.now()}`, role: "user", text: prompt };
      const botMsg = { id: `a-${Date.now() + 1}`, role: "assistant", text: assistantText };
      try {
        const supabase = getDataClient();
        const isCustomThread = threadId && threadId !== "default" && !threadId.startsWith("local-");
        await supabase.from("ai_messages").insert([
          { role: "user", text: prompt, ...(isCustomThread ? { thread_id: threadId } : {}) },
          { role: "assistant", text: assistantText, ...(isCustomThread ? { thread_id: threadId } : {}) },
        ]);
      } catch {
        // non-fatal
      }
      return { userMsg, botMsg };
    },

    // --- Daily Streaks, Quest Coin Rewards & Leaderboards ---
    async getDailyStreak() {
      const today = new Date().toISOString().slice(0, 10);
      try {
        const userId = await getUserId();
        const supabase = getDataClient();
        const { data } = await supabase.from("profiles").select("streak_count, last_active_date").eq("id", userId).single();
        const count = data?.streak_count ?? 0;
        return {
          count,
          checkedInToday: data?.last_active_date === today,
          nextRewardCoins: Math.min(50, (count + 1) * 5),
        };
      } catch {
        return { count: 1, checkedInToday: false, nextRewardCoins: 10 };
      }
    },

    async checkInDailyStreak() {
      const today = new Date().toISOString().slice(0, 10);
      const userId = await getUserId();
      const supabase = getDataClient();
      const { data: prof } = await supabase.from("profiles").select("streak_count, last_active_date, coin_balance").eq("id", userId).single();
      if (prof?.last_active_date === today) {
        return { count: prof.streak_count ?? 1, coinsAwarded: 0, alreadyCheckedIn: true };
      }
      const nextCount = (prof?.streak_count ?? 0) + 1;
      const coinsAwarded = Math.min(50, nextCount * 5);
      await supabase
        .from("profiles")
        .update({
          streak_count: nextCount,
          last_active_date: today,
          coin_balance: (prof?.coin_balance ?? 0) + coinsAwarded,
        })
        .eq("id", userId);
      return { count: nextCount, coinsAwarded, alreadyCheckedIn: false };
    },

    async claimQuestReward(questId, coinReward = 20) {
      const supabase = getDataClient();
      const { data, error } = await supabase.rpc("claim_quest_reward", {
        p_quest_id: questId,
        p_coins: coinReward,
      });
      if (error) throw error;
      return { claimed: true, coinsAwarded: data?.coins_awarded ?? coinReward };
    },

    async getWeeklyLeaderboards() {
      try {
        const supabase = getDataClient();
        const [{ data: topPosts }, { data: topGifts }] = await Promise.all([
          supabase.from("posts").select("user_id, views_count, profiles:user_id (id, username, display_name, avatar_url, is_verified)").order("views_count", { ascending: false }).limit(40),
          supabase.from("gifts").select("sender_id, amount, profiles:sender_id (id, username, display_name, avatar_url)").order("created_at", { ascending: false }).limit(100),
        ]);

        const creatorTotals = new Map();
        for (const p of topPosts ?? []) {
          if (!p.profiles?.id) continue;
          const cur = creatorTotals.get(p.profiles.id) || {
            id: p.profiles.id,
            username: p.profiles.username,
            name: p.profiles.display_name || p.profiles.username,
            avatar: p.profiles.avatar_url,
            verified: Boolean(p.profiles.is_verified),
            score: 0,
            metric: "views",
          };
          cur.score += p.views_count ?? 0;
          creatorTotals.set(p.profiles.id, cur);
        }

        const supporterTotals = new Map();
        for (const g of topGifts ?? []) {
          if (!g.profiles?.id) continue;
          const cur = supporterTotals.get(g.profiles.id) || {
            id: g.profiles.id,
            username: g.profiles.username,
            name: g.profiles.display_name || g.profiles.username,
            avatar: g.profiles.avatar_url,
            score: 0,
            metric: "coins gifted",
          };
          cur.score += g.amount ?? 0;
          supporterTotals.set(g.profiles.id, cur);
        }

        return {
          topCreators: [...creatorTotals.values()].sort((a, b) => b.score - a.score).slice(0, 10).map((c, i) => ({ rank: i + 1, ...c })),
          topSupporters: [...supporterTotals.values()].sort((a, b) => b.score - a.score).slice(0, 10).map((s, i) => ({ rank: i + 1, ...s })),
        };
      } catch {
        return { topCreators: [], topSupporters: [] };
      }
    },
  };
}
