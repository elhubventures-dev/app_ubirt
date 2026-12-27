import {
  mockAiMessages,
  mockConversations,
  mockCreatorStats,
  mockFeedCommentsByPost,
  mockFeedPosts,
  mockMessagesByChat,
  mockNotifications,
  mockUploads,
} from "@/api/mockData";

import { validateMediaFile } from "@/lib/uploadPolicy";
import { calculateGiftSplit } from "@/lib/giftSplit";
import { SIGNUP_BONUS_COINS } from "@/lib/wallet";
import { createSection2MockMethods } from "@/api/section2MockMethods";

const wait = (ms = 150) => new Promise((resolve) => setTimeout(resolve, ms));

let feedPosts = structuredClone(mockFeedPosts);
let conversations = structuredClone(mockConversations);
let messagesByChat = structuredClone(mockMessagesByChat);
let aiMessages = structuredClone(mockAiMessages);
let creatorStats = structuredClone(mockCreatorStats);
let commentsByPost = structuredClone(mockFeedCommentsByPost);
let uploads = structuredClone(mockUploads).map((upload) => ({
  ...upload,
  status: upload.status ?? "draft",
}));
let typingByChat = {};
let hiddenMessageIds = new Set();
let follows = [];
let aiConversationMeta = { title: "UBIRT Assistant" };
let mockProfileExtras = {
  bio: "Digital creator & tech enthusiast. Building the future of content on UBIRT. 🚀",
  phone: "",
  website: "",
  location: "",
  cover: "",
};
let mockPlatformBalance = SIGNUP_BONUS_COINS;
let mockGiftBalance = 0;
let mockReceiverGiftBalances = {};
let notifications = structuredClone(mockNotifications);
let hiddenPostIds = new Set();

function buildDefaultModerationReports() {
  const firstPost = mockFeedPosts[0];
  return [
    {
      id: "rep-demo-post-1",
      targetType: "post",
      targetId: firstPost?.id || "post-1",
      targetPreview: {
        kind: "post",
        id: firstPost?.id || "post-1",
        caption: firstPost?.caption || "Behind-the-scenes lighting breakdown for creators",
        mediaUrl: firstPost?.thumbnail || firstPost?.image || firstPost?.mediaUrl || null,
        mediaType: firstPost?.mediaType || "image",
        isHidden: false,
        authorId: "creator-maya",
        authorName: firstPost?.author || "Maya Lin",
        authorUsername: firstPost?.username || firstPost?.handle?.replace("@", "") || "mayalin",
        authorAvatar: firstPost?.avatar || null,
      },
      reason: "Misleading promotional claim",
      details: "Reported as undisclosed sponsored product placement.",
      status: "pending",
      createdAt: new Date(Date.now() - 2 * 3600000).toISOString(),
      reporterName: "Kofi Mensah",
      reporterUsername: "devkofi",
      resolutionNote: null,
      actionTaken: null,
    },
    {
      id: "rep-demo-comment-1",
      targetType: "comment",
      targetId: "comment-demo-42",
      targetPreview: {
        kind: "comment",
        id: "comment-demo-42",
        postId: firstPost?.id || "post-1",
        body: "DM me on external telegram for guaranteed 10x crypto returns right now!!!",
        isHidden: false,
        authorId: "user-spam-01",
        authorName: "FastPromoBot",
        authorUsername: "fastpromobot",
        authorAvatar: null,
      },
      reason: "Spam or scam link",
      details: "Repeatedly posting off-platform financial solicitation in comment threads.",
      status: "pending",
      createdAt: new Date(Date.now() - 4 * 3600000).toISOString(),
      reporterName: "Maya Lin",
      reporterUsername: "mayalin",
      resolutionNote: null,
      actionTaken: null,
    },
    {
      id: "rep-demo-profile-1",
      targetType: "user",
      targetId: "user-impersonator-9",
      targetPreview: {
        kind: "profile",
        id: "user-impersonator-9",
        username: "ubirt_official_giveaway",
        displayName: "UBIRT Official Giveaway",
        bio: "Send 500 coins to double your balance instantly. Verified staff account.",
        avatarUrl: null,
        warningCount: 1,
        suspendedAt: null,
        isVerified: false,
      },
      reason: "Impersonation & account fraud",
      details: "Impersonating platform staff to solicit coins from new users.",
      status: "pending",
      createdAt: new Date(Date.now() - 7 * 3600000).toISOString(),
      reporterName: "Alex Rivera",
      reporterUsername: "alexdemo",
      resolutionNote: null,
      actionTaken: null,
    },
  ];
}

let moderationReports = buildDefaultModerationReports();

const storageKey = "ubirt.mock.state.v1";

function canUseStorage() {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function hydrateState() {
  if (!canUseStorage()) return;
  const raw = window.localStorage.getItem(storageKey);
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw);
    feedPosts = parsed.feedPosts ?? feedPosts;
    conversations = parsed.conversations ?? conversations;
    messagesByChat = parsed.messagesByChat ?? messagesByChat;
    aiMessages = parsed.aiMessages ?? aiMessages;
    creatorStats = parsed.creatorStats ?? creatorStats;
    commentsByPost = parsed.commentsByPost ?? commentsByPost;
    uploads = parsed.uploads ?? uploads;
    typingByChat = parsed.typingByChat ?? typingByChat;
    hiddenMessageIds = new Set(parsed.hiddenMessageIds ?? []);
    aiConversationMeta = parsed.aiConversationMeta ?? aiConversationMeta;
    follows = parsed.follows ?? follows;
    mockProfileExtras = parsed.mockProfileExtras ?? mockProfileExtras;
    mockPlatformBalance = parsed.mockPlatformBalance ?? parsed.mockWalletBalance ?? mockPlatformBalance;
    mockGiftBalance = parsed.mockGiftBalance ?? mockGiftBalance;
    mockReceiverGiftBalances = parsed.mockReceiverGiftBalances ?? parsed.mockReceiverBalances ?? mockReceiverGiftBalances;
    hiddenPostIds = new Set(parsed.hiddenPostIds ?? []);
    moderationReports = Array.isArray(parsed.moderationReports) ? parsed.moderationReports : moderationReports;
  } catch {
    window.localStorage.removeItem(storageKey);
  }
}

function persistState() {
  if (!canUseStorage()) return;
  window.localStorage.setItem(
    storageKey,
    JSON.stringify({
      feedPosts,
      conversations,
      messagesByChat,
      aiMessages,
      creatorStats,
      commentsByPost,
      uploads,
      typingByChat,
      aiConversationMeta,
      follows,
      mockProfileExtras,
      mockPlatformBalance,
      mockGiftBalance,
      mockReceiverGiftBalances,
      hiddenMessageIds: [...hiddenMessageIds],
      hiddenPostIds: [...hiddenPostIds],
      moderationReports,
    })
  );
}

hydrateState();

export const mockApi = {
  async getFeed(feedType = "foryou") {
    await wait();
    const visible = feedPosts.filter(
      (p) =>
        !hiddenPostIds.has(p.id) &&
        (!p.scheduledAt || new Date(p.scheduledAt).getTime() <= Date.now())
    );
    if (feedType === "following") {
      return visible.filter((post) => follows.includes(post.author.toLowerCase()));
    }
    return this.rankPostsForUser(visible);
  },
  async getFeedPost(postId) {
    await wait();
    const post = feedPosts.find((p) => p.id === postId);
    if (!post) throw new Error("Post not found");
    return post;
  },
  async toggleLike(postId) {
    await wait();
    feedPosts = feedPosts.map((post) => {
      if (post.id !== postId) return post;
      const nextLiked = !post.liked;
      return {
        ...post,
        liked: nextLiked,
        likes: Math.max(0, (post.likes ?? 0) + (nextLiked ? 1 : -1)),
      };
    });
    persistState();
    return feedPosts.find((post) => post.id === postId);
  },
  async toggleBookmark(postId) {
    await wait();
    feedPosts = feedPosts.map((post) =>
      post.id === postId ? { ...post, bookmarked: !post.bookmarked } : post
    );
    persistState();
    return feedPosts.find((post) => post.id === postId);
  },
  async toggleFollow(username) {
    await wait();
    const uname = username.toLowerCase();
    if (follows.includes(uname)) {
       follows = follows.filter(u => u !== uname);
    } else {
       follows.push(uname);
    }
    persistState();
    return follows.includes(uname);
  },
  async isFollowing(username) {
    await wait();
    return follows.includes(username.toLowerCase());
  },
  _mockUsersFromPosts() {
    const seen = new Map();
    for (const post of feedPosts) {
      const username = (post.handle?.replace("@", "") || post.author?.toLowerCase().replace(/\s+/g, "_") || "user").toLowerCase();
      if (!seen.has(username)) {
        seen.set(username, {
          id: `user-${username}`,
          username,
          name: post.author ?? username,
          avatar: null,
        });
      }
    }
    return [...seen.values()];
  },
  async getFollowers(username) {
    await wait();
    const uname = username.toLowerCase();
    return this._mockUsersFromPosts()
      .filter((u) => u.username !== uname)
      .slice(0, 5)
      .map((u) => ({
        ...u,
        isFollowing: follows.includes(u.username),
        isSelf: false,
      }));
  },
  async getFollowing(username) {
    await wait();
    const uname = username.toLowerCase();
    const all = this._mockUsersFromPosts();
    const followingUsers = follows
      .map((followedUsername) => all.find((u) => u.username === followedUsername))
      .filter(Boolean);
    if (followingUsers.length) {
      return followingUsers.map((u) => ({
        ...u,
        isFollowing: follows.includes(u.username),
        isSelf: u.username === uname,
      }));
    }
    return all
      .filter((u) => u.username !== uname)
      .slice(0, 3)
      .map((u) => ({
        ...u,
        isFollowing: follows.includes(u.username),
        isSelf: false,
      }));
  },
  async getPublicProfile(username) {
    await wait();
    const uname = username.toLowerCase();
    const posts = feedPosts.filter(
      (p) =>
        p.username?.toLowerCase() === uname ||
        p.handle === `@${uname}` ||
        p.author?.toLowerCase() === uname
    );
    return {
      id: `user-${uname}`,
      username: uname,
      name: posts[0]?.author ?? username,
      avatar: null,
      bio: mockProfileExtras.bio,
      website: mockProfileExtras.website,
      location: mockProfileExtras.location,
      followers: 12400,
      following: 240,
      totalLikes: posts.reduce((s, p) => s + (p.likes ?? 0), 0),
      isFollowing: follows.includes(uname),
      posts: posts.length ? posts : feedPosts.slice(0, 6),
    };
  },
  async getTransactions() {
    await wait();
    return [
      { id: "tx1", label: "Signup Bonus", coins: SIGNUP_BONUS_COINS, time: "Yesterday", type: "credit" },
      { id: "tx2", label: "Gift to @creator", coins: -50, time: "Today", type: "debit" },
    ];
  },
  async getWalletBalance() {
    await wait(100);
    return {
      platformCoins: mockPlatformBalance,
      giftCoins: mockGiftBalance,
    };
  },

  async convertGiftCoins(amount) {
    await wait(120);
    const parsedAmount = Math.floor(Number(amount) || 0);
    if (parsedAmount <= 0) {
      throw new Error("Enter a valid amount to convert.");
    }
    if (mockGiftBalance < parsedAmount) {
      throw new Error("Insufficient gift coins.");
    }
    mockGiftBalance -= parsedAmount;
    mockPlatformBalance += parsedAmount;
    persistState();
    return {
      success: true,
      amount: parsedAmount,
      platformCoins: mockPlatformBalance,
      giftCoins: mockGiftBalance,
    };
  },
  async getTrendingTags() {
    await wait();
    const counts = {};
    for (const post of feedPosts) {
      for (const tag of post.tags ?? []) {
        counts[tag] = (counts[tag] ?? 0) + 1;
      }
    }
    const sorted = Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([tag]) => tag);
    return sorted.length ? sorted : ["#Tech", "#Vlog", "#Tutorial", "#Lifestyle", "#Comedy", "#Music"];
  },
  async recordVideoView(postId) {
    await wait(50);
    feedPosts = feedPosts.map((p) =>
      p.id === postId ? { ...p, views: (p.views ?? 0) + 1 } : p
    );
    persistState();
  },
  async getComments(postId) {
    await wait();
    return commentsByPost[postId] ?? [];
  },
  async analyzeCommentToxicity(text) {
    await wait(200);
    const toxicWords = ["hate", "stupid", "idiot", "ugly"];
    return toxicWords.some(word => text.toLowerCase().includes(word));
  },
  async addComment(postId, text) {
    await wait();
    const comment = { id: `c-${Date.now()}`, author: "You", text, isMine: true };
    commentsByPost = {
      ...commentsByPost,
      [postId]: [...(commentsByPost[postId] ?? []), comment],
    };
    feedPosts = feedPosts.map((post) =>
      post.id === postId ? { ...post, comments: (post.comments ?? 0) + 1 } : post
    );
    persistState();
    return comment;
  },
  async deleteComment(postId, commentId) {
    await wait(80);
    const list = commentsByPost[postId] ?? [];
    const next = list.filter((comment) => comment.id !== commentId);
    if (next.length === list.length) return;
    commentsByPost = { ...commentsByPost, [postId]: next };
    feedPosts = feedPosts.map((post) =>
      post.id === postId
        ? { ...post, comments: Math.max(0, (post.comments ?? 0) - 1) }
        : post
    );
    persistState();
  },
  async deletePost(postId) {
    await wait();
    feedPosts = feedPosts.filter(p => p.id !== postId);
    persistState();
    return true;
  },
  async sendGift(postId, amount) {
    await wait();
    const giftAmount = Math.floor(Number(amount) || 0);
    if (giftAmount <= 0) {
      throw new Error("Invalid gift amount.");
    }
    if (mockPlatformBalance < giftAmount) {
      throw new Error("Insufficient platform coins.");
    }

    const post = feedPosts.find((p) => p.id === postId);
    if (!post) {
      throw new Error("Post not found.");
    }

    const { receiverAmount, platformFee } = calculateGiftSplit(giftAmount);
    const receiverKey = post.handle?.replace("@", "") || post.author?.toLowerCase().replace(/\s+/g, "_") || "creator";

    mockPlatformBalance -= giftAmount;
    mockReceiverGiftBalances[receiverKey] = (mockReceiverGiftBalances[receiverKey] ?? 0) + receiverAmount;

    notifications.unshift({
      id: `n-gift-${Date.now()}`,
      type: "gift",
      text: `You received ${receiverAmount} gift coins from a ${giftAmount} coin gift (80%).`,
      time: "now",
      read: false,
    });
    persistState();

    return {
      success: true,
      amount: giftAmount,
      receiverAmount,
      platformFee,
      senderBalance: mockPlatformBalance,
      receiverGiftBalance: mockReceiverGiftBalances[receiverKey],
    };
  },
  async getCreatorAnalytics(days = 28) {
    await wait(300);
    const scale = days / 28;
    const fmt = (offsetDays) => {
      const d = new Date();
      d.setDate(d.getDate() - offsetDays);
      return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    };
    const chartBuckets = days <= 7 ? 7 : 10;
    const rawValues = [320, 480, 290, 610, 440, 790, 920, 680, 850, 1040]
      .slice(0, chartBuckets)
      .map((v) => Math.max(10, Math.round(v * scale)));
    const maxVal = Math.max(...rawValues, 1);
    const chartLabels = rawValues.map((_, idx) => {
      const offset = Math.round(((chartBuckets - 1 - idx) / Math.max(chartBuckets - 1, 1)) * (days - 1));
      return fmt(offset);
    });
    const topPosts = [...feedPosts]
      .sort((a, b) => (b.views ?? b.likes * 12) - (a.views ?? a.likes * 12))
      .slice(0, 5)
      .map((p) => ({
        id: p.id,
        caption: p.caption || "Untitled post",
        media_url: p.media_url,
        views: p.views ?? Math.max(120, (p.likes ?? 0) * 14),
        likes: p.likes ?? 0,
        comments: p.comments ?? 0,
        subscribersOnly: Boolean(p.subscribersOnly),
      }));

    return {
      followers: Math.round(12400 * scale),
      views: Math.round(84200 * scale),
      completionRate: 78,
      earnings: Math.round(5400 * scale),
      chartData: rawValues.map((v) => Math.max(10, Math.round((v / maxVal) * 100))),
      chartValues: rawValues,
      chartLabels,
      dateRange: {
        startLabel: fmt(days - 1),
        midLabel: fmt(Math.floor((days - 1) / 2)),
        endLabel: fmt(0),
      },
      growthPct: days <= 7 ? 8 : days >= 90 ? 24 : 12,
      topPosts,
      demographics: {
        topLocations: [
          { label: "Lagos, Nigeria", count: 4820, pct: 39 },
          { label: "London, UK", count: 2730, pct: 22 },
          { label: "New York, USA", count: 2110, pct: 17 },
          { label: "Accra, Ghana", count: 1490, pct: 12 },
        ],
        engagement: {
          likes: Math.round(6420 * scale),
          comments: Math.round(980 * scale),
          bookmarks: Math.round(1340 * scale),
          profileViews: Math.round(3210 * scale),
          activeSubscribers: 42,
        },
      },
    };
  },
  async getSavedPosts() {
    await wait(120);
    return feedPosts.filter((p) => p.bookmarked);
  },
  async getLikedPosts() {
    await wait(120);
    return feedPosts.filter((p) => p.liked);
  },
  async getRepostedPosts() {
    await wait(120);
    return feedPosts.filter((p) => Boolean(p.repostOf));
  },
  async search(query) {
    await wait();
    const q = query.trim().toLowerCase();
    if (!q) return { users: [], posts: [], tags: [] };
    const postResults = feedPosts
      .filter((p) => `${p.author} ${p.caption}`.toLowerCase().includes(q))
      .map((p) => ({ ...p, type: "video" }));
    const users = conversations
      .filter((c) => c.name.toLowerCase().includes(q))
      .map((c) => ({
        id: c.id,
        username: c.name.toLowerCase().replace(/\s/g, ""),
        name: c.name,
        avatar: null,
      }));
    return { users, posts: postResults, tags: [`#${q}`] };
  },
  async getSuggestedCreators(limit = 4) {
    await wait();
    return [1, 2, 3, 4].map((i) => ({
      id: `creator-${i}`,
      username: `creator${i}`,
      name: `Creator ${i}`,
      avatar: null,
    }));
  },
  async getConversations(options = {}) {
    await wait();
    const includeArchived = Boolean(options.includeArchived);
    return [...conversations]
      .filter((c) => (includeArchived ? c.archived : !c.archived))
      .sort((a, b) => {
      const aTime = a.sortAt ? new Date(a.sortAt).getTime() : 0;
      const bTime = b.sortAt ? new Date(b.sortAt).getTime() : 0;
      return bTime - aTime;
    });
  },
  async markConversationRead(chatId) {
    await wait(40);
    conversations = conversations.map((c) =>
      c.id === chatId ? { ...c, unread: 0, lastReadAt: new Date().toISOString() } : c
    );
    persistState();
    return true;
  },
  async getConversation(chatId) {
    await wait(80);
    const chat = conversations.find((c) => c.id === chatId);
    if (chat?.type === "group") {
      return {
        id: chatId,
        type: "group",
        name: chat.name ?? "Group",
        avatar: chat.avatar ?? null,
        memberCount: chat.memberCount ?? 1,
        myRole: "owner",
        canManage: true,
        inviteCode: "mockinvite",
        members: [],
        memberReads: [],
        chatTheme: "default",
        isMuted: false,
        showReadReceipts: true,
      };
    }
    return {
      id: chatId,
      type: "direct",
      peerId: chat?.peerId ?? null,
      name: chat?.name ?? "Chat",
      username: chat?.username ?? null,
      avatar: chat?.avatar ?? null,
      lastSeenAt: chat?.lastSeenAt ?? new Date().toISOString(),
      peerLastReadAt: chat?.lastReadAt ?? null,
      peerShowReadReceipts: true,
      chatTheme: "default",
      isMuted: false,
      showReadReceipts: true,
    };
  },
  async updateLastSeen() {
    return true;
  },
  async startConversation(targetUserId) {
    await wait();
    const existing = conversations.find((c) => c.peerId === targetUserId);
    if (existing) return { id: existing.id, name: existing.name };

    const suggested = await this.getSuggestedCreators();
    const user = suggested.find((u) => u.id === targetUserId) ?? {
      id: targetUserId,
      name: "User",
      username: "user",
    };

    const chatId = `c-${Date.now()}`;
    const chat = {
      id: chatId,
      peerId: targetUserId,
      name: user.name,
      lastMessage: "Say hello!",
      updatedAt: "now",
      sortAt: new Date().toISOString(),
      unread: 0,
    };
    conversations = [chat, ...conversations];
    messagesByChat = { ...messagesByChat, [chatId]: [] };
    persistState();
    return { id: chatId, name: chat.name };
  },
  async createGroupConversation(title, memberIds = []) {
    await wait();
    const chatId = `g-${Date.now()}`;
    const inviteCode = `mock${Date.now().toString(36).slice(-8)}`;
    const chat = {
      id: chatId,
      type: "group",
      name: title,
      memberCount: 1 + memberIds.length,
      lastMessage: "Group created",
      updatedAt: "now",
      sortAt: new Date().toISOString(),
      unread: 0,
    };
    conversations = [chat, ...conversations];
    messagesByChat = { ...messagesByChat, [chatId]: [] };
    persistState();
    return {
      id: chatId,
      type: "group",
      name: title,
      avatar: null,
      memberCount: chat.memberCount,
      myRole: "owner",
      canManage: true,
      inviteCode,
      members: [],
    };
  },
  async joinGroupViaInvite(inviteCode) {
    await wait();
    throw new Error("Group invites require Supabase (live mode).");
  },
  async addGroupMembers() {
    await wait();
    return true;
  },
  async updateGroupMemberRole() {
    await wait();
    return true;
  },
  async removeGroupMember() {
    await wait();
    return true;
  },
  async regenerateGroupInvite() {
    await wait();
    return `mock${Date.now().toString(36).slice(-8)}`;
  },
  async getMessages(chatId) {
    await wait();
    return (messagesByChat[chatId] ?? []).filter((message) => !hiddenMessageIds.has(message.id));
  },
  async getChatTyping(chatId) {
    await wait(60);
    return Boolean(typingByChat[chatId]);
  },
  subscribeToMessages(chatId, handlers) {
    return () => {};
  },
  async deleteMessage(messageId, scope = "me") {
    await wait(80);
    if (scope === "me") {
      hiddenMessageIds = new Set([...hiddenMessageIds, messageId]);
      persistState();
      return { scope: "me" };
    }

    for (const chatId of Object.keys(messagesByChat)) {
      const next = (messagesByChat[chatId] ?? []).filter((m) => m.id !== messageId);
      if (next.length !== (messagesByChat[chatId] ?? []).length) {
        messagesByChat = { ...messagesByChat, [chatId]: next };
        hiddenMessageIds.delete(messageId);
        const visible = next.filter((m) => !hiddenMessageIds.has(m.id));
        const last = visible[visible.length - 1];
        conversations = conversations.map((c) =>
          c.id === chatId
            ? {
                ...c,
                lastMessage: last?.text ?? "No messages yet",
                updatedAt: last ? "now" : c.updatedAt,
              }
            : c
        );
        persistState();
        return { scope: "everyone" };
      }
    }
    return { scope: "everyone" };
  },
  subscribeToPresence(chatId, onPresenceChange) {
    return () => {};
  },
  async updateTypingStatus(chatId, isTyping) {
    return true;
  },
  async sendMessage(chatId, text, attachment, options = {}) {
    await wait();
    const isVoice = attachment?.type === "audio";
    const isMediaAttachment = attachment && ["image", "video", "file"].includes(attachment.type);
    const mediaUrl = isVoice
      ? URL.createObjectURL(attachment.file)
      : isMediaAttachment
        ? attachment.existingUrl || (attachment.file ? URL.createObjectURL(attachment.file) : null)
        : null;
    const mediaType = isVoice ? "audio" : isMediaAttachment ? attachment.type : null;
    const ppvPriceCoins = Math.max(0, Number(options.ppvPriceCoins || 0));

    const fallbackLabel = options.sharedPostId
      ? "Shared a post"
      : isVoice
        ? "Voice message"
        : mediaType === "image"
          ? "Photo"
          : mediaType === "video"
            ? "Video"
            : mediaType === "file"
              ? attachment.fileName || attachment.file?.name || "Attachment"
              : "";

    const message = {
      id: `m-${Date.now()}`,
      role: "me",
      text: text || fallbackLabel,
      status: "sent",
      mediaUrl,
      mediaType,
      fileName: attachment?.fileName || attachment?.file?.name || null,
      fileSize: attachment?.fileSize || attachment?.file?.size || null,
      mediaDuration:
        isVoice && attachment.durationMs > 0
          ? Math.max(1, Math.round(attachment.durationMs / 100) / 10)
          : null,
      replyToId: options.replyToId ?? null,
      replyTo: null,
      sharedPostId: options.sharedPostId ?? null,
      sharedPost: options.sharedPostId ? { id: options.sharedPostId, caption: "Shared post" } : null,
      forwardedFromId: options.forwardedFromId ?? null,
      ppvPriceCoins,
      ppvUnlocked: ppvPriceCoins <= 0,
      isCallLog: Boolean(options.isCallLog),
      callMeta: options.callMeta ?? null,
      editedAt: null,
      reactions: [],
      createdAt: new Date().toISOString(),
    };
    messagesByChat = {
      ...messagesByChat,
      [chatId]: [...(messagesByChat[chatId] ?? []), message],
    };
    const now = new Date().toISOString();
    conversations = conversations.map((c) =>
      c.id === chatId
        ? {
            ...c,
            lastMessage: message.text,
            updatedAt: "now",
            sortAt: now,
            unread: 0,
          }
        : c
    );
    persistState();
    if (!options.isCallLog) {
      typingByChat = { ...typingByChat, [chatId]: true };
      globalThis.setTimeout(() => {
        messagesByChat = {
          ...messagesByChat,
          [chatId]: (messagesByChat[chatId] ?? []).map((msg) =>
            msg.id === message.id ? { ...msg, status: "delivered" } : msg
          ),
        };
        persistState();
      }, 900);
      globalThis.setTimeout(() => {
        const reply = {
          id: `r-${Date.now()}`,
          role: "other",
          text: "Nice one. I will review and circle back.",
          createdAt: new Date().toISOString(),
        };
        messagesByChat = {
          ...messagesByChat,
          [chatId]: [...(messagesByChat[chatId] ?? []), reply],
        };
        typingByChat = { ...typingByChat, [chatId]: false };
        const replyAt = new Date().toISOString();
        conversations = conversations.map((c) =>
          c.id === chatId
            ? { ...c, lastMessage: reply.text, updatedAt: "now", sortAt: replyAt, unread: (c.unread ?? 0) + 1 }
            : c
        );
        persistState();
      }, 1500);
    }
    return message;
  },
  async getAiMessages() {
    await wait();
    return aiMessages;
  },
  async askAi(prompt) {
    await wait(250);
    const userMsg = { id: `u-${Date.now()}`, role: "user", text: prompt };
    const botMsg = {
      id: `a-${Date.now() + 1}`,
      role: "assistant",
      text: `Draft response for: "${prompt}". Next step: refine tone and publish.`,
    };
    aiMessages = [...aiMessages, userMsg, botMsg];
    persistState();
    return { userMsg, botMsg };
  },
  async retryLastAiResponse() {
    await wait(200);
    const lastUser = [...aiMessages].reverse().find((msg) => msg.role === "user");
    if (!lastUser) return null;
    const retryMsg = {
      id: `a-${Date.now()}`,
      role: "assistant",
      text: `Retry response for: "${lastUser.text}". Alternative angle: lead with audience pain point.`,
    };
    aiMessages = [...aiMessages, retryMsg];
    persistState();
    return retryMsg;
  },
  async getAiConversationMeta() {
    await wait();
    return aiConversationMeta;
  },
  async renameAiConversation(title) {
    await wait(100);
    aiConversationMeta = { ...aiConversationMeta, title };
    persistState();
    return aiConversationMeta;
  },
  async deleteAiMessage(messageId) {
    await wait(100);
    aiMessages = aiMessages.filter((message) => message.id !== messageId);
    persistState();
    return true;
  },
  async updateDeviceToken(token, meta = {}) {
    await wait(200);
    console.log("Mock: Device token updated:", token, meta);
    return true;
  },
  async clearAiConversation() {
    await wait(100);
    aiMessages = mockAiMessages;
    persistState();
    return aiMessages;
  },
  async getCreatorStats() {
    const totalLikes = feedPosts.reduce((sum, post) => sum + (post.likes ?? 0), 0);
    return {
      views: 45000,
      followers: 1200,
      following: follows.length,
      totalLikes,
      completionRate: 78,
    };
  },

  async getAchievements() {
    const claimedToday = this.getClaimedQuestIdsToday();
    return {
      xp: 2450,
      level: 12,
      xpForNextLevel: 14400,
      xpProgress: 68,
      badges: ["1", "2", "3"],
      quests: [
        { id: "upload", title: "Publish a Post", progress: 1, total: 1, reward: 100, coinReward: 25, completed: true, claimed: claimedToday.includes("upload") },
        { id: "comments", title: "Leave 3 Comments", progress: 3, total: 3, reward: 30, coinReward: 15, completed: true, claimed: claimedToday.includes("comments") },
        { id: "views", title: "Reach 1,000 Views", progress: 450, total: 1000, reward: 50, coinReward: 30, completed: false, claimed: claimedToday.includes("views") },
      ],
    };
  },
  async saveUpload(payload, file = null) {
    await wait();
    let mediaUrl = null;
    let mediaType = "image";
    let mediaUrls = [];

    if (Array.isArray(payload.carouselFiles) && payload.carouselFiles.length > 0) {
      mediaUrls = payload.carouselFiles.map((f) => {
        validateMediaFile(f);
        return URL.createObjectURL(f);
      });
      mediaUrl = mediaUrls[0];
      mediaType = "carousel";
    } else if (file) {
      mediaType = validateMediaFile(file);
      mediaUrl = URL.createObjectURL(file);
    }

    creatorStats = { ...creatorStats, views: creatorStats.views + 140 };
    const isScheduled = Boolean(payload.scheduledAt && new Date(payload.scheduledAt).getTime() > Date.now());
    const upload = {
      id: `upload-${Date.now()}`,
      status: isScheduled ? "scheduled" : "draft",
      media_url: mediaUrl,
      media_type: mediaType,
      media_urls: mediaUrls,
      cover_url: payload.coverUrl ?? null,
      trim_start: payload.trimStart ?? null,
      trim_end: payload.trimEnd ?? null,
      scheduled_at: payload.scheduledAt ?? null,
      remix_of: payload.remixOf ?? null,
      remix_type: payload.remixType ?? null,
      remixSource: payload.remixSource ?? null,
      ppv_price_coins: Number(payload.ppvPriceCoins || 0),
      co_author_status: payload.coAuthorUsername ? "pending" : "accepted",
      ...payload,
    };
    uploads = [upload, ...uploads];
    persistState();
    return upload;
  },
  async getUploads() {
    await wait();
    return uploads;
  },
  async updateUpload(uploadId, patch) {
    await wait();
    const existing = uploads.find((upload) => upload.id === uploadId);
    uploads = uploads.map((upload) => (upload.id === uploadId ? { ...upload, ...patch } : upload));
    const updated = uploads.find((upload) => upload.id === uploadId) ?? null;
    if (existing?.media_url && updated?.status === "published") {
      const caption = updated.description || updated.title || "";
      feedPosts = feedPosts.map((post) =>
        post.media_url === existing.media_url ? { ...post, caption } : post
      );
    }
    persistState();
    return updated;
  },
  async deleteUpload(uploadId) {
    await wait();
    const upload = uploads.find((u) => u.id === uploadId);
    if (!upload) throw new Error("Upload not found");
    if (upload.media_url) {
      feedPosts = feedPosts.filter((post) => post.media_url !== upload.media_url);
    }
    uploads = uploads.filter((u) => u.id !== uploadId);
    persistState();
    return true;
  },
  async publishUpload(uploadId, options = {}) {
    await wait();
    const upload = uploads.find((u) => u.id === uploadId);
    if (!upload) return null;

    const subscribersOnly = Boolean(options.subscribersOnly ?? upload.subscribersOnly);
    const scheduledAt = options.scheduledAt ?? upload.scheduledAt ?? upload.scheduled_at ?? null;
    const isScheduledFuture = Boolean(scheduledAt && new Date(scheduledAt).getTime() > Date.now());
    const nextStatus = isScheduledFuture ? "scheduled" : "published";

    uploads = uploads.map((u) =>
      u.id === uploadId ? { ...u, status: nextStatus, subscribersOnly, scheduledAt } : u
    );

    const newPost = {
      id: `post-${Date.now()}`,
      author: "You",
      username: "alexdemo",
      handle: "@alexdemo",
      caption: upload.description || upload.title,
      tags: upload.category ? [`#${upload.category}`] : [],
      likes: 0,
      comments: 0,
      views: 0,
      liked: false,
      bookmarked: false,
      media_url: upload.media_url,
      media_urls: upload.media_urls ?? [],
      media_type: upload.media_type,
      coverUrl: upload.coverUrl ?? upload.cover_url ?? null,
      trimStart: upload.trimStart ?? upload.trim_start ?? null,
      trimEnd: upload.trimEnd ?? upload.trim_end ?? null,
      scheduledAt,
      remixOf: upload.remixOf ?? upload.remix_of ?? null,
      remixType: upload.remixType ?? upload.remix_type ?? null,
      remixSource: upload.remixSource ?? null,
      ppvPriceCoins: Number(upload.ppvPriceCoins ?? upload.ppv_price_coins ?? 0),
      soundId: upload.audio && upload.audio !== "original" ? upload.audio : null,
      locationTag: upload.locationTag || null,
      coAuthorUsername: upload.coAuthorUsername?.replace(/^@/, "") || null,
      coAuthorStatus: upload.coAuthorUsername ? "pending" : "accepted",
      subscribersOnly,
      filter: upload.filter ?? "none",
      captions: upload.captions ?? [],
      createdAt: new Date().toISOString(),
    };
    feedPosts = [newPost, ...feedPosts];

    persistState();
    return { ...upload, status: nextStatus, subscribersOnly, scheduledAt };
  },
  async getNotifications() {
    await wait();
    return notifications;
  },
  async resolveNotificationLink(item) {
    const { getNotificationPath } = await import("@/lib/notificationLinks");
    return getNotificationPath(item);
  },
  async markNotificationRead(notificationId) {
    await wait();
    notifications = notifications.map((n) =>
      n.id === notificationId ? { ...n, read: true } : n
    );
    persistState();
    return true;
  },
  async markAllNotificationsRead() {
    await wait();
    notifications = notifications.map((n) => ({ ...n, read: true }));
    persistState();
    return true;
  },
  async getOwnProfile() {
    await wait();
    return {
      name: "Alex Demo",
      username: "alexdemo",
      avatar: null,
      cover: mockProfileExtras.cover,
      bio: mockProfileExtras.bio,
      phone: mockProfileExtras.phone,
      website: mockProfileExtras.website,
      location: mockProfileExtras.location,
    };
  },
  async updateProfile({ name, username, bio, phone, website, location, avatarFile, coverFile }) {
    await wait();
    let avatarUrl = undefined;
    let coverUrl = undefined;
    if (avatarFile) {
      avatarUrl = URL.createObjectURL(avatarFile);
    }
    if (coverFile) {
      coverUrl = URL.createObjectURL(coverFile);
    }
    mockProfileExtras = {
      bio: bio ?? mockProfileExtras.bio,
      phone: phone ?? mockProfileExtras.phone,
      website: website ?? mockProfileExtras.website,
      location: location ?? mockProfileExtras.location,
      cover: coverUrl ?? mockProfileExtras.cover,
    };
    persistState();
    return {
      name,
      username,
      avatar: avatarUrl,
      cover: mockProfileExtras.cover,
      bio: mockProfileExtras.bio,
      phone: mockProfileExtras.phone,
      website: mockProfileExtras.website,
      location: mockProfileExtras.location,
    };
  },

  async getBlockedUserIds() {
    await wait();
    return [];
  },

  async blockUser() {
    await wait();
    return true;
  },

  async unblockUser() {
    await wait();
    return true;
  },

  async isUserBlocked() {
    await wait();
    return false;
  },

  async submitReport() {
    await wait();
    return true;
  },

  async getNotificationPreferences() {
    await wait();
    return {
      inApp: true,
      likes: true,
      comments: true,
      messages: true,
      follows: true,
      gifts: true,
    };
  },

  async updateNotificationPreferences(prefs) {
    await wait();
    return prefs;
  },

  async searchMessages(chatId, query) {
    await wait();
    const q = query?.trim()?.toLowerCase();
    if (!q) return [];
    return (messagesByChat[chatId] ?? []).filter((m) => m.text?.toLowerCase().includes(q));
  },

  async toggleMessageReaction(messageId, emoji) {
    await wait();
    for (const chatId of Object.keys(messagesByChat)) {
      const list = messagesByChat[chatId] ?? [];
      const idx = list.findIndex((m) => m.id === messageId);
      if (idx === -1) continue;
      const msg = list[idx];
      const reactions = [...(msg.reactions ?? [])];
      const existing = reactions.find((r) => r.mine);
      if (existing?.emoji === emoji) {
        msg.reactions = reactions.filter((r) => !r.mine);
      } else {
        const filtered = reactions.filter((r) => !r.mine);
        filtered.push({ emoji, count: 1, mine: true, userIds: ["me"] });
        msg.reactions = filtered;
      }
      messagesByChat = { ...messagesByChat, [chatId]: [...list] };
      persistState();
      return { removed: existing?.emoji === emoji, emoji };
    }
    return { removed: false, emoji };
  },

  subscribeToReadReceipts() {
    return () => {};
  },

  subscribeToMessageReactions() {
    return () => {};
  },

  async setConversationMuted(chatId, hours) {
    await wait();
    conversations = conversations.map((c) =>
      c.id === chatId
        ? {
            ...c,
            isMuted: hours > 0,
            mutedUntil: hours > 0 ? new Date(Date.now() + hours * 3600000).toISOString() : null,
          }
        : c
    );
    persistState();
    return { mutedUntil: hours > 0 ? conversations.find((c) => c.id === chatId)?.mutedUntil : null };
  },

  async setConversationArchived(chatId, archived = true) {
    await wait();
    conversations = conversations.map((c) => (c.id === chatId ? { ...c, archived: Boolean(archived) } : c));
    persistState();
    return { archived };
  },

  async updateChatTheme(chatId, theme) {
    await wait();
    return { theme };
  },

  async updateShowReadReceipts(show) {
    await wait();
    return { showReadReceipts: show };
  },

  async getShowReadReceipts() {
    await wait();
    return true;
  },

  async requestWithdrawal({ amount }) {
    await wait();
    return `wd-${amount}-${Date.now()}`;
  },

  async getWithdrawalRequests() {
    await wait();
    return [];
  },

  async updateGroupAvatar() {
    await wait();
    return null;
  },

  async repostPost(postId) {
    await wait();
    const original = feedPosts.find((p) => p.id === postId);
    if (!original) throw new Error("Post not found");
    const repost = {
      ...original,
      id: `repost-${Date.now()}`,
      repostOf: postId,
      originalUsername: original.username,
      caption: original.caption,
    };
    feedPosts = [repost, ...feedPosts];
    persistState();
    return repost;
  },

  async pinPost(postId) {
    await wait();
    return true;
  },

  async unpinPost() {
    await wait();
    return true;
  },

  async getPostIdForUpload() {
    await wait();
    return null;
  },

  async getCreatorEarnings(days = 28) {
    await wait();
    const scale = days / 28;
    const gifts = Math.round(80 * scale);
    const tips = Math.round(30 * scale);
    const subscriptions = Math.round(10 * scale);
    return {
      giftCoins: gifts + tips + subscriptions,
      referralCode: "creator",
      totals: { gifts, tips, subscriptions, all: gifts + tips + subscriptions },
      topGifters: [{ id: "u1", name: "Fan One", total: Math.max(10, Math.round(50 * scale)) }],
      conversions: [],
      linkClicks: Math.max(1, Math.round(12 * scale)),
      recentTips: [],
      chartData: [20, 40, 30, 60, 45, 80, 55],
    };
  },

  async getCreatorMonetizationSettings() {
    await wait();
    const callCfg = this.getPaidCallConfig();
    return {
      subscriptionPrice: 200,
      subscriptionDescription: "Exclusive posts and early access",
      tipMinCoins: 10,
      paidDmPrice: 50,
      paidCallPriceCoins: callCfg.paidCallPriceCoins,
      paidCallRatePerMin: callCfg.paidCallRatePerMin,
      referralCode: "creator",
    };
  },

  async updateCreatorMonetization(payload = {}) {
    await wait();
    if (payload.paidCallPriceCoins !== undefined || payload.paidCallRatePerMin !== undefined) {
      this.setPaidCallConfig({
        paidCallPriceCoins: Number(payload.paidCallPriceCoins || 0),
        paidCallRatePerMin: Number(payload.paidCallRatePerMin || 0),
      });
    }
    return true;
  },

  async subscribeToCreator() {
    await wait();
    return { success: true, price: 200, expires_at: new Date(Date.now() + 30 * 86400000).toISOString() };
  },

  async sendCreatorTip({ amount }) {
    await wait();
    return { success: true, amount, receiver_amount: Math.floor(amount * 0.8), conversation_id: null };
  },

  async promotePost(_postId, coins) {
    await wait();
    return { success: true, coins_spent: coins };
  },

  async applyReferralCode() {
    await wait();
    return { success: true, bonus_coins: 50 };
  },

  async recordProfileLinkClick() {
    return true;
  },

  async hasCompletedPurchase() {
    await wait();
    return false;
  },

  async getTrendingPosts(limit = 20) {
    await wait();
    return feedPosts.slice(0, limit);
  },

  async getExploreFeed() {
    await wait();
    const tags = await this.getTrendingTags(8);
    return {
      trendingPosts: feedPosts.slice(0, 8),
      trendingTags: tags,
      soundTrends: [],
      locationTags: [],
    };
  },

  async getPostsBySound(soundId) {
    await wait();
    return feedPosts.filter((p) => p.soundId === soundId);
  },

  async getPostsByLocation(locationTag) {
    await wait();
    return feedPosts.filter((p) => p.locationTag === locationTag);
  },

  async votePoll() {
    await wait();
    return { success: true };
  },

  async getProfileQuestions() {
    await wait();
    return [];
  },

  async submitProfileQuestion() {
    await wait();
    return "q-mock";
  },

  async answerProfileQuestion() {
    await wait();
    return true;
  },

  async confirmAgeGate() {
    await wait();
    localStorage.setItem("ubirt.pref.ageConfirmed", "true");
    return new Date().toISOString();
  },

  async getAgeConfirmedAt() {
    await wait();
    return localStorage.getItem("ubirt.pref.ageConfirmed") ? new Date().toISOString() : null;
  },

  async getIsAdmin() {
    await wait();
    return true;
  },

  async getModerationQueue(status = "pending") {
    await wait();
    return moderationReports.filter((r) => (status === "all" ? true : r.status === status));
  },

  async reviewReport(reportId, { status = "reviewed", resolutionNote = null, actionTaken = "none" } = {}) {
    await wait();
    const allowedActions = ["none", "warned", "content_hidden", "user_suspended", "dismissed"];
    const normalizedAction = allowedActions.includes(actionTaken) ? actionTaken : "none";
    const now = new Date().toISOString();

    moderationReports = moderationReports.map((r) => {
      if (r.id !== reportId) return r;
      let nextPreview = r.targetPreview ? { ...r.targetPreview } : null;
      if (normalizedAction === "content_hidden") {
        if (r.targetType === "post" && r.targetId) {
          hiddenPostIds.add(r.targetId);
        }
        if (nextPreview) nextPreview.isHidden = true;
      } else if (normalizedAction === "warned" && nextPreview?.kind === "profile") {
        nextPreview.warningCount = Number(nextPreview.warningCount || 0) + 1;
      } else if (normalizedAction === "user_suspended" && nextPreview?.kind === "profile") {
        nextPreview.suspendedAt = now;
      }
      return {
        ...r,
        status,
        resolutionNote: resolutionNote || null,
        actionTaken: normalizedAction,
        reviewedAt: now,
        targetPreview: nextPreview,
      };
    });

    persistState();
    return true;
  },

  async getWalletAuditLog() {
    await wait();
    return [];
  },
};

Object.assign(
  mockApi,
  createSection2MockMethods({
    getFollows: () => follows,
    getConversations: () => conversations,
    sendMessage: (...args) => mockApi.sendMessage(...args),
    updateChatMessage: (chatId, messageId, updater) => {
      const list = messagesByChat[chatId] ?? [];
      let updated = null;
      messagesByChat = {
        ...messagesByChat,
        [chatId]: list.map((m) => {
          if (m.id !== messageId) return m;
          updated = updater(m);
          return updated;
        }),
      };
      persistState();
      return updated;
    },
    deductCoins: (amount) => {
      if (mockPlatformBalance < amount) {
        throw new Error(`Insufficient coins (need ${amount}, have ${mockPlatformBalance}).`);
      }
      mockPlatformBalance -= amount;
      persistState();
    },
    creditCoins: (amount) => {
      mockPlatformBalance += amount;
      persistState();
    },
  })
);
