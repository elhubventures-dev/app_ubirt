import { validateMediaFile } from "@/lib/uploadPolicy";
import { rankForYouFeed } from "@/lib/feedRanking";

const S2_STORAGE_KEY = "ubirt.mock.section2.v1";

const DEFAULT_STORIES = [
  {
    id: "story-1",
    userId: "creator-maya",
    author: "Maya Lin",
    username: "mayalin",
    avatar: "https://api.dicebear.com/9.x/notionists/svg?seed=mayalin",
    mediaUrl: "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=900&q=80",
    mediaType: "image",
    caption: "Behind the scenes shooting today's reel 🎬✨",
    createdAt: new Date(Date.now() - 2 * 3600000).toISOString(),
    expiresAt: new Date(Date.now() + 22 * 3600000).toISOString(),
    views: [
      { id: "v1", username: "devkofi", name: "Kofi Mensah", viewedAt: new Date(Date.now() - 3600000).toISOString() },
      { id: "v2", username: "sarah_v", name: "Sarah V", viewedAt: new Date(Date.now() - 1800000).toISOString() },
    ],
    reactions: [{ id: "r1", username: "devkofi", emoji: "🔥" }],
    viewedByMe: false,
  },
  {
    id: "story-2",
    userId: "creator-kofi",
    author: "Kofi Mensah",
    username: "devkofi",
    avatar: "https://api.dicebear.com/9.x/notionists/svg?seed=devkofi",
    mediaUrl: "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=900&q=80",
    mediaType: "image",
    caption: "New sound pack dropping tonight at 8PM 🎧",
    createdAt: new Date(Date.now() - 5 * 3600000).toISOString(),
    expiresAt: new Date(Date.now() + 19 * 3600000).toISOString(),
    views: [],
    reactions: [],
    viewedByMe: false,
  },
];

const DEFAULT_LIVE_ROOMS = [
  {
    id: "live-1",
    hostId: "creator-maya",
    hostName: "Maya Lin",
    hostUsername: "mayalin",
    hostAvatar: "https://api.dicebear.com/9.x/notionists/svg?seed=mayalin",
    title: "Live Studio Q&A + Lighting Breakdown",
    mode: "video",
    category: "Tech",
    status: "live",
    viewerCount: 142,
    totalGiftsCoins: 680,
    startedAt: new Date(Date.now() - 25 * 60000).toISOString(),
    messages: [
      { id: "lm-1", username: "devkofi", name: "Kofi", text: "That key light setup looks super crisp!", giftCoins: 0, createdAt: new Date(Date.now() - 4 * 60000).toISOString() },
      { id: "lm-2", username: "sarah_v", name: "Sarah V", text: "Sent Rocket!", giftCoins: 100, giftName: "Rocket", createdAt: new Date(Date.now() - 2 * 60000).toISOString() },
    ],
    cohostRequests: [
      { id: "chr-1", userId: "u-kofi", username: "devkofi", name: "Kofi Mensah", status: "pending" },
    ],
    speakers: [
      { id: "creator-maya", username: "mayalin", name: "Maya Lin", role: "host", muted: false },
    ],
  },
  {
    id: "live-2",
    hostId: "creator-kofi",
    hostName: "Kofi Mensah",
    hostUsername: "devkofi",
    hostAvatar: "https://api.dicebear.com/9.x/notionists/svg?seed=devkofi",
    title: "Creator Monetization Roundtable (Audio Space)",
    mode: "audio",
    category: "Business",
    status: "live",
    viewerCount: 89,
    totalGiftsCoins: 320,
    startedAt: new Date(Date.now() - 40 * 60000).toISOString(),
    messages: [
      { id: "lm-3", username: "mayalin", name: "Maya Lin", text: "Great point about PPV exclusives!", giftCoins: 50, giftName: "Fire", createdAt: new Date(Date.now() - 5 * 60000).toISOString() },
    ],
    cohostRequests: [],
    speakers: [
      { id: "creator-kofi", username: "devkofi", name: "Kofi Mensah", role: "host", muted: false },
      { id: "creator-maya", username: "mayalin", name: "Maya Lin", role: "speaker", muted: false },
    ],
  },
];

const DEFAULT_COAUTHOR_INVITES = [
  {
    id: "coauth-1",
    postId: "1",
    postTitle: "Midnight Rooftop Sound Session",
    fromUsername: "mayalin",
    fromName: "Maya Lin",
    status: "pending",
    createdAt: new Date(Date.now() - 3 * 3600000).toISOString(),
  },
];

const DEFAULT_AI_THREADS = [
  {
    id: "thread-default",
    title: "Creator Growth & Scripts",
    updatedAt: new Date().toISOString(),
    messages: [
      {
        id: "ai-welcome",
        role: "assistant",
        text: "Welcome to UBIRT AI Co-Pilot. Enable Creator Context above so I can inspect your recent views, engagement, and top posts for tailored advice.",
      },
    ],
  },
];

const DEFAULT_VERIFICATION_REQUESTS = [
  {
    id: "ver-1",
    userId: "creator-maya",
    username: "mayalin",
    fullName: "Maya Lin",
    category: "Filmmaker & Educator",
    portfolioUrl: "https://ubirt.ai/@mayalin",
    notes: "50K+ followers across platforms, original daily filmmaking breakdowns.",
    status: "pending",
    createdAt: new Date(Date.now() - 12 * 3600000).toISOString(),
  },
];

const DEFAULT_ADMIN_WITHDRAWALS = [
  {
    id: "wd-demo-1",
    userId: "creator-kofi",
    username: "devkofi",
    accountName: "Kofi Mensah",
    amount: 500,
    amountNgn: 5000,
    payoutMethod: "bank_transfer",
    bankCode: "058",
    accountNumber: "0123456789",
    status: "pending",
    provider: null,
    providerReference: null,
    paidAt: null,
    createdAt: new Date(Date.now() - 6 * 3600000).toISOString(),
  },
  {
    id: "wd-demo-2",
    userId: "creator-maya",
    username: "mayalin",
    accountName: "Maya Lin",
    amount: 1200,
    amountNgn: 12000,
    payoutMethod: "bank_transfer",
    bankCode: "044",
    accountNumber: "0987654321",
    status: "approved",
    provider: "paystack",
    providerReference: "paystack_trf_seed01",
    paidAt: null,
    createdAt: new Date(Date.now() - 18 * 3600000).toISOString(),
  },
];

function loadS2State() {
  const fallback = {
    stories: structuredClone(DEFAULT_STORIES),
    liveRooms: structuredClone(DEFAULT_LIVE_ROOMS),
    coAuthorInvites: structuredClone(DEFAULT_COAUTHOR_INVITES),
    unlockedPostIds: [],
    unlockedMessageIds: [],
    paidCallConfig: { paidCallPriceCoins: 150, paidCallRatePerMin: 20 },
    verificationRequests: structuredClone(DEFAULT_VERIFICATION_REQUESTS),
    myVerificationRequest: null,
    adminWithdrawals: structuredClone(DEFAULT_ADMIN_WITHDRAWALS),
    aiThreads: structuredClone(DEFAULT_AI_THREADS),
    claimedQuests: {},
    streak: { count: 4, lastCheckIn: null },
    notInterestedPostIds: [],
    notInterestedCreators: [],
    dislikedTags: [],
    watchCompletionByTag: {},
    isAdminDemo: true,
  };
  if (typeof window === "undefined" || !window.localStorage) return fallback;
  try {
    const raw = window.localStorage.getItem(S2_STORAGE_KEY);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

let s2 = loadS2State();

function persistS2() {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    window.localStorage.setItem(S2_STORAGE_KEY, JSON.stringify(s2));
  } catch {
    // ignore quota errors
  }
}

const wait = (ms = 120) => new Promise((r) => setTimeout(r, ms));

export function createSection2MockMethods(helpers) {
  return {
    // --- Personalized Feed Ranking & Feedback ---
    rankPostsForUser(posts) {
      const likedTags = new Map();
      for (const p of posts) {
        if (p.liked) {
          for (const t of p.tags ?? []) {
            const key = String(t).replace(/^#/, "").toLowerCase();
            likedTags.set(key, (likedTags.get(key) ?? 0) + 1);
          }
        }
      }
      const watchMap = new Map(Object.entries(s2.watchCompletionByTag || {}));
      const ranked = rankForYouFeed(posts, {
        followedSet: new Set(helpers.getFollows().map((f) => f.toLowerCase())),
        notInterestedPostIds: new Set(s2.notInterestedPostIds),
        notInterestedCreators: new Set(s2.notInterestedCreators),
        dislikedTags: new Set(s2.dislikedTags),
        likedTags,
        watchCompletionByTag: watchMap,
      });
      return ranked.map((p) => ({
        ...p,
        ppvUnlocked: !p.ppvPriceCoins || p.username === "alexdemo" || s2.unlockedPostIds.includes(p.id),
      }));
    },

    async markPostNotInterested(post) {
      await wait(60);
      if (post?.id && !s2.notInterestedPostIds.includes(post.id)) {
        s2.notInterestedPostIds = [...s2.notInterestedPostIds, post.id];
      }
      const creatorKey = String(post?.username || post?.author || "").toLowerCase();
      if (creatorKey && !s2.notInterestedCreators.includes(creatorKey)) {
        s2.notInterestedCreators = [...s2.notInterestedCreators, creatorKey];
      }
      for (const tag of post?.tags ?? []) {
        const clean = String(tag).replace(/^#/, "").toLowerCase();
        if (clean && !s2.dislikedTags.includes(clean)) {
          s2.dislikedTags = [...s2.dislikedTags, clean];
        }
      }
      persistS2();
      return true;
    },

    async recordWatchCompletion(post, ratio = 1) {
      const clamped = Math.max(0, Math.min(1, Number(ratio) || 0));
      for (const tag of post?.tags ?? []) {
        const clean = String(tag).replace(/^#/, "").toLowerCase();
        if (!clean) continue;
        const prev = Number(s2.watchCompletionByTag?.[clean] ?? 0.5);
        s2.watchCompletionByTag = {
          ...(s2.watchCompletionByTag || {}),
          [clean]: Number((prev * 0.7 + clamped * 0.3).toFixed(2)),
        };
      }
      persistS2();
      return true;
    },

    // --- 24-Hour Stories ---
    async getStories() {
      await wait(80);
      const now = Date.now();
      s2.stories = s2.stories.filter((st) => new Date(st.expiresAt).getTime() > now);
      return s2.stories;
    },

    async createStory({ file, caption = "", backgroundColor = null }) {
      await wait(120);
      let mediaUrl = null;
      let mediaType = "image";
      if (file) {
        mediaType = validateMediaFile(file);
        mediaUrl = URL.createObjectURL(file);
      } else {
        mediaUrl = "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=900&q=80";
      }
      const story = {
        id: `story-${Date.now()}`,
        userId: "me",
        author: "You",
        username: "alexdemo",
        avatar: "https://api.dicebear.com/9.x/notionists/svg?seed=alexdemo",
        mediaUrl,
        mediaType,
        caption: caption.trim(),
        backgroundColor,
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 24 * 3600000).toISOString(),
        views: [],
        reactions: [],
        viewedByMe: true,
      };
      s2.stories = [story, ...s2.stories];
      persistS2();
      return story;
    },

    async viewStory(storyId) {
      s2.stories = s2.stories.map((st) => {
        if (st.id !== storyId) return st;
        const hasView = (st.views ?? []).some((v) => v.username === "alexdemo");
        return {
          ...st,
          viewedByMe: true,
          views: hasView
            ? st.views
            : [...(st.views ?? []), { id: `v-${Date.now()}`, username: "alexdemo", name: "Alex Demo", viewedAt: new Date().toISOString() }],
        };
      });
      persistS2();
      return true;
    },

    async reactStory(storyId, emoji) {
      await wait(50);
      s2.stories = s2.stories.map((st) =>
        st.id === storyId
          ? {
              ...st,
              reactions: [...(st.reactions ?? []), { id: `r-${Date.now()}`, username: "alexdemo", emoji }],
            }
          : st
      );
      persistS2();
      return true;
    },

    async replyToStory(story, text) {
      await wait(100);
      const chats = helpers.getConversations();
      const targetChat = chats.find((c) => c.type !== "group") || chats[0];
      if (targetChat) {
        await helpers.sendMessage(targetChat.id, `Replied to @${story.username}'s story: ${text}`);
      }
      return { sent: true, conversationId: targetChat?.id ?? null };
    },

    // --- Co-Author Invites ---
    async getCoAuthorInvites() {
      await wait(60);
      return s2.coAuthorInvites;
    },

    async respondCoAuthorInvite(inviteId, status) {
      await wait(80);
      s2.coAuthorInvites = s2.coAuthorInvites.map((inv) =>
        inv.id === inviteId ? { ...inv, status } : inv
      );
      persistS2();
      return { id: inviteId, status };
    },

    // --- Live Rooms & Audio Spaces ---
    async getLiveRooms() {
      await wait(80);
      return s2.liveRooms.filter((r) => r.status === "live");
    },

    async getLiveRoom(roomId) {
      await wait(60);
      return s2.liveRooms.find((r) => r.id === roomId) ?? null;
    },

    async createLiveRoom({ title, mode = "video", category = "General" }) {
      await wait(120);
      const room = {
        id: `live-${Date.now()}`,
        hostId: "me",
        hostName: "Alex Demo",
        hostUsername: "alexdemo",
        hostAvatar: "https://api.dicebear.com/9.x/notionists/svg?seed=alexdemo",
        title: title.trim(),
        mode: mode === "audio" ? "audio" : "video",
        category,
        status: "live",
        viewerCount: 1,
        totalGiftsCoins: 0,
        startedAt: new Date().toISOString(),
        messages: [
          {
            id: `lm-${Date.now()}`,
            username: "ubirt",
            name: "UBIRT Live",
            text: `Welcome to "${title.trim()}"! Be respectful and enjoy the stream.`,
            giftCoins: 0,
            createdAt: new Date().toISOString(),
          },
        ],
        cohostRequests: [],
        speakers: [{ id: "me", username: "alexdemo", name: "Alex Demo", role: "host", muted: false }],
      };
      s2.liveRooms = [room, ...s2.liveRooms];
      persistS2();
      return room;
    },

    async sendLiveMessage(roomId, { text, giftCoins = 0, giftName = null }) {
      await wait(50);
      const msg = {
        id: `lm-${Date.now()}`,
        username: "alexdemo",
        name: "Alex Demo",
        text,
        giftCoins,
        giftName,
        createdAt: new Date().toISOString(),
      };
      if (giftCoins > 0) {
        helpers.deductCoins(giftCoins);
      }
      s2.liveRooms = s2.liveRooms.map((r) =>
        r.id === roomId
          ? {
              ...r,
              totalGiftsCoins: (r.totalGiftsCoins || 0) + giftCoins,
              messages: [...(r.messages ?? []), msg],
            }
          : r
      );
      persistS2();
      return msg;
    },

    async requestLiveCohost(roomId) {
      await wait(80);
      s2.liveRooms = s2.liveRooms.map((r) => {
        if (r.id !== roomId) return r;
        if ((r.cohostRequests ?? []).some((req) => req.username === "alexdemo")) return r;
        return {
          ...r,
          cohostRequests: [
            ...(r.cohostRequests ?? []),
            { id: `chr-${Date.now()}`, userId: "me", username: "alexdemo", name: "Alex Demo", status: "pending" },
          ],
        };
      });
      persistS2();
      return true;
    },

    async respondLiveCohost(roomId, requestId, status) {
      await wait(80);
      s2.liveRooms = s2.liveRooms.map((r) => {
        if (r.id !== roomId) return r;
        const target = (r.cohostRequests ?? []).find((req) => req.id === requestId);
        const nextRequests = (r.cohostRequests ?? []).map((req) =>
          req.id === requestId ? { ...req, status } : req
        );
        const nextSpeakers =
          status === "accepted" && target && !(r.speakers ?? []).some((sp) => sp.username === target.username)
            ? [...(r.speakers ?? []), { id: target.userId, username: target.username, name: target.name, role: "speaker", muted: false }]
            : r.speakers ?? [];
        return { ...r, cohostRequests: nextRequests, speakers: nextSpeakers };
      });
      persistS2();
      return true;
    },

    async endLiveRoom(roomId) {
      await wait(80);
      s2.liveRooms = s2.liveRooms.map((r) =>
        r.id === roomId ? { ...r, status: "ended", endedAt: new Date().toISOString() } : r
      );
      persistS2();
      return true;
    },

    // --- Richer Messaging: Edit, Forward, Locked DM Unlock, Call Logs ---
    async editMessage(chatId, messageId, newText) {
      await wait(80);
      const updated = helpers.updateChatMessage(chatId, messageId, (m) => ({
        ...m,
        text: newText.trim(),
        editedAt: new Date().toISOString(),
      }));
      return updated;
    },

    async forwardMessage(targetChatId, sourceMessage) {
      await wait(80);
      return helpers.sendMessage(
        targetChatId,
        sourceMessage.text || (sourceMessage.mediaType ? `Forwarded ${sourceMessage.mediaType}` : "Forwarded message"),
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
      await wait(40);
      const label =
        status === "missed"
          ? `Missed ${callType} call`
          : status === "declined"
          ? `Declined ${callType} call`
          : `${callType === "video" ? "Video" : "Audio"} call${durationSec ? ` · ${Math.max(1, Math.round(durationSec / 60))}m` : ""}`;
      return helpers.sendMessage(chatId, label, null, {
        isCallLog: true,
        callMeta: { callType, status, durationSec },
      });
    },

    async unlockPpvMessage(chatId, messageId, priceCoins) {
      await wait(120);
      if (priceCoins > 0) {
        helpers.deductCoins(priceCoins);
      }
      if (!s2.unlockedMessageIds.includes(messageId)) {
        s2.unlockedMessageIds = [...s2.unlockedMessageIds, messageId];
      }
      helpers.updateChatMessage(chatId, messageId, (m) => ({ ...m, ppvUnlocked: true }));
      persistS2();
      return { unlocked: true, coinsPaid: priceCoins };
    },

    isMessageUnlocked(messageId) {
      return s2.unlockedMessageIds.includes(messageId);
    },

    // --- PPV Posts & Paid 1:1 Calls ---
    async unlockPpvPost(postId, priceCoins = 0) {
      await wait(120);
      if (priceCoins > 0) {
        helpers.deductCoins(priceCoins);
      }
      if (!s2.unlockedPostIds.includes(postId)) {
        s2.unlockedPostIds = [...s2.unlockedPostIds, postId];
      }
      persistS2();
      return { unlocked: true, coinsPaid: priceCoins };
    },

    async bookPaidCallSession({ creatorId, creatorUsername, coins, callType = "video", minutes = 15 }) {
      await wait(150);
      helpers.deductCoins(coins);
      return {
        booked: true,
        coinsPaid: coins,
        creatorId,
        creatorUsername,
        callType,
        minutes,
        sessionId: `paid-call-${Date.now()}`,
      };
    },

    getPaidCallConfig() {
      return s2.paidCallConfig;
    },

    setPaidCallConfig(patch) {
      s2.paidCallConfig = { ...s2.paidCallConfig, ...patch };
      persistS2();
    },

    // --- Creator Verification & Admin Automated Payouts ---
    async getMyVerificationRequest() {
      await wait(60);
      return s2.myVerificationRequest;
    },

    async submitVerificationRequest({ fullName, category, portfolioUrl, notes }) {
      await wait(120);
      const req = {
        id: `ver-${Date.now()}`,
        userId: "me",
        username: "alexdemo",
        fullName: fullName.trim(),
        category: category.trim() || "Creator",
        portfolioUrl: portfolioUrl.trim() || null,
        notes: notes.trim() || null,
        status: "pending",
        createdAt: new Date().toISOString(),
      };
      s2.myVerificationRequest = req;
      s2.verificationRequests = [req, ...s2.verificationRequests];
      persistS2();
      return req;
    },

    async getVerificationRequests(status = "pending") {
      await wait(80);
      return s2.verificationRequests.filter((r) => (status === "all" ? true : r.status === status));
    },

    async reviewVerificationRequest(requestId, { status, note = "" }) {
      await wait(100);
      s2.verificationRequests = s2.verificationRequests.map((r) =>
        r.id === requestId
          ? { ...r, status, reviewerNote: note, reviewedAt: new Date().toISOString() }
          : r
      );
      if (s2.myVerificationRequest?.id === requestId) {
        s2.myVerificationRequest = {
          ...s2.myVerificationRequest,
          status,
          reviewerNote: note,
        };
      }
      persistS2();
      return { id: requestId, status };
    },

    async getAdminWithdrawals(status = "pending") {
      await wait(80);
      return s2.adminWithdrawals.filter((w) => (status === "all" ? true : w.status === status));
    },

    async disburseWithdrawal(withdrawalId, { action = "approve", provider = "paystack", reference } = {}) {
      await wait(160);
      const now = new Date().toISOString();
      let nextStatus = "rejected";
      let ref = null;
      let nextProvider = null;
      let paidAt = null;

      if (action === "approve") {
        nextStatus = "approved";
        nextProvider = provider;
        ref = reference?.trim() || `${provider}_trf_${Date.now().toString(36)}`;
      } else if (action === "mark_paid") {
        nextStatus = "paid";
        nextProvider = provider || "manual";
        ref = reference?.trim() || `manual_paid_${Date.now().toString(36)}`;
        paidAt = now;
      }

      s2.adminWithdrawals = s2.adminWithdrawals.map((w) =>
        w.id === withdrawalId
          ? {
              ...w,
              status: nextStatus,
              provider: nextStatus === "rejected" ? null : (nextProvider || w.provider || "manual"),
              providerReference: nextStatus === "rejected" ? null : (ref || w.providerReference),
              paidAt: nextStatus === "paid" ? paidAt : w.paidAt ?? null,
              processedAt: now,
            }
          : w
      );
      persistS2();
      return { id: withdrawalId, status: nextStatus, reference: ref, paidAt };
    },

    // --- Multi-Thread AI Co-Pilot ---
    async getAiThreads() {
      await wait(50);
      return s2.aiThreads.map(({ id, title, updatedAt, messages }) => ({
        id,
        title,
        updatedAt,
        messageCount: messages.length,
      }));
    },

    async getAiThreadMessages(threadId) {
      await wait(50);
      const thread = s2.aiThreads.find((t) => t.id === threadId) ?? s2.aiThreads[0];
      return thread?.messages ?? [];
    },

    async createAiThread(title = "New Creator Chat") {
      await wait(60);
      const thread = {
        id: `thread-${Date.now()}`,
        title,
        updatedAt: new Date().toISOString(),
        messages: [],
      };
      s2.aiThreads = [thread, ...s2.aiThreads];
      persistS2();
      return thread;
    },

    async renameAiThread(threadId, title) {
      await wait(50);
      s2.aiThreads = s2.aiThreads.map((t) => (t.id === threadId ? { ...t, title: title.trim() || t.title } : t));
      persistS2();
      return true;
    },

    async deleteAiThread(threadId) {
      await wait(50);
      s2.aiThreads = s2.aiThreads.filter((t) => t.id !== threadId);
      if (s2.aiThreads.length === 0) {
        s2.aiThreads = structuredClone(DEFAULT_AI_THREADS);
      }
      persistS2();
      return true;
    },

    async askAiInThread(threadId, prompt, { creatorContext = null, onChunk = null } = {}) {
      const targetId = threadId || s2.aiThreads[0]?.id;
      const userMsg = { id: `u-${Date.now()}`, role: "user", text: prompt };

      let replyText = "";
      if (creatorContext) {
        const topTitle = creatorContext.topPosts?.[0]?.title || creatorContext.topPosts?.[0]?.caption || "your top post";
        replyText = `Based on your creator stats (${creatorContext.followers ?? 1200} followers · ${creatorContext.views ?? 45000} views · ${creatorContext.engagementRate ?? 6.4}% engagement), here's a tailored plan for "${prompt}":\n\n1. Open with a 2-second visual hook inspired by "${topTitle}".\n2. Add an interactive poll or PPV bonus clip to boost comments & monetization.\n3. Schedule your next post for peak evening engagement and invite a co-author to double reach.`;
      } else {
        replyText = `Here's a crisp UBIRT creator plan for "${prompt}":\n\n• Hook (0-3s): Start with the payoff frame before explaining.\n• Middle (3-15s): Deliver 3 punchy takeaways with on-screen captions.\n• CTA (15-20s): Invite viewers to Duet/Remix or drop a comment.`;
      }

      // Simulate token streaming cleanly when onChunk callback is provided
      if (typeof onChunk === "function") {
        const words = replyText.split(" ");
        let acc = "";
        for (let i = 0; i < words.length; i++) {
          acc += (i === 0 ? "" : " ") + words[i];
          onChunk(acc);
          await wait(14);
        }
      } else {
        await wait(220);
      }

      const botMsg = { id: `a-${Date.now() + 1}`, role: "assistant", text: replyText };
      s2.aiThreads = s2.aiThreads.map((t) => {
        if (t.id !== targetId) return t;
        const autoTitle = t.messages.length <= 1 ? prompt.slice(0, 36) : t.title;
        return {
          ...t,
          title: autoTitle,
          updatedAt: new Date().toISOString(),
          messages: [...t.messages, userMsg, botMsg],
        };
      });
      persistS2();
      return { userMsg, botMsg };
    },

    // --- Streaks, Quest Coin Rewards & Weekly Leaderboards ---
    async getDailyStreak() {
      await wait(50);
      const today = new Date().toISOString().slice(0, 10);
      return {
        count: s2.streak.count,
        checkedInToday: s2.streak.lastCheckIn === today,
        nextRewardCoins: Math.min(50, (s2.streak.count + 1) * 5),
      };
    },

    async checkInDailyStreak() {
      await wait(100);
      const today = new Date().toISOString().slice(0, 10);
      if (s2.streak.lastCheckIn === today) {
        return { count: s2.streak.count, coinsAwarded: 0, alreadyCheckedIn: true };
      }
      const nextCount = (s2.streak.count || 0) + 1;
      const coinsAwarded = Math.min(50, nextCount * 5);
      s2.streak = { count: nextCount, lastCheckIn: today };
      helpers.creditCoins(coinsAwarded);
      persistS2();
      return { count: nextCount, coinsAwarded, alreadyCheckedIn: false };
    },

    getClaimedQuestIdsToday() {
      const today = new Date().toISOString().slice(0, 10);
      return s2.claimedQuests?.[today] ?? [];
    },

    async claimQuestReward(questId, coinReward = 20) {
      await wait(100);
      const today = new Date().toISOString().slice(0, 10);
      const claimed = s2.claimedQuests?.[today] ?? [];
      if (claimed.includes(questId)) {
        throw new Error("Already claimed today.");
      }
      s2.claimedQuests = { ...s2.claimedQuests, [today]: [...claimed, questId] };
      helpers.creditCoins(coinReward);
      persistS2();
      return { claimed: true, coinsAwarded: coinReward };
    },

    async getWeeklyLeaderboards() {
      await wait(80);
      return {
        topCreators: [
          { rank: 1, id: "creator-maya", username: "mayalin", name: "Maya Lin", avatar: "https://api.dicebear.com/9.x/notionists/svg?seed=mayalin", score: 128400, metric: "views", verified: true },
          { rank: 2, id: "creator-kofi", username: "devkofi", name: "Kofi Mensah", avatar: "https://api.dicebear.com/9.x/notionists/svg?seed=devkofi", score: 94200, metric: "views", verified: true },
          { rank: 3, id: "me", username: "alexdemo", name: "Alex Demo (You)", avatar: "https://api.dicebear.com/9.x/notionists/svg?seed=alexdemo", score: 45000, metric: "views", verified: false },
          { rank: 4, id: "creator-sarah", username: "sarah_v", name: "Sarah V", avatar: "https://api.dicebear.com/9.x/notionists/svg?seed=sarah_v", score: 31800, metric: "views", verified: false },
        ],
        topSupporters: [
          { rank: 1, id: "sup-1", username: "amara_g", name: "Amara Gold", avatar: "https://api.dicebear.com/9.x/notionists/svg?seed=amara_g", score: 2450, metric: "coins gifted" },
          { rank: 2, id: "sup-2", username: "liam_studio", name: "Liam Studio", avatar: "https://api.dicebear.com/9.x/notionists/svg?seed=liam_studio", score: 1620, metric: "coins gifted" },
          { rank: 3, id: "me", username: "alexdemo", name: "Alex Demo (You)", avatar: "https://api.dicebear.com/9.x/notionists/svg?seed=alexdemo", score: 840, metric: "coins gifted" },
          { rank: 4, id: "sup-4", username: "tunde_x", name: "Tunde X", avatar: "https://api.dicebear.com/9.x/notionists/svg?seed=tunde_x", score: 510, metric: "coins gifted" },
        ],
      };
    },
  };
}
