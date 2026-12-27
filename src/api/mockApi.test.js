import { describe, expect, it } from "vitest";
import { mockApi } from "@/api/mockApi";

describe("mockApi", () => {
  it("returns feed items", async () => {
    const feed = await mockApi.getFeed();
    expect(Array.isArray(feed)).toBe(true);
    expect(feed.length).toBeGreaterThan(0);
  });

  it("adds a comment to a post", async () => {
    const postId = "post-1";
    const before = await mockApi.getComments(postId);
    await mockApi.addComment(postId, "Test comment");
    const after = await mockApi.getComments(postId);
    expect(after.length).toBe(before.length + 1);
    expect(after.at(-1)?.text).toBe("Test comment");
  });

  it("deletes the user's own comment", async () => {
    const postId = "post-1";
    const comment = await mockApi.addComment(postId, "Delete me");
    await mockApi.deleteComment(postId, comment.id);
    const comments = await mockApi.getComments(postId);
    expect(comments.some((item) => item.id === comment.id)).toBe(false);
  });

  it("saves uploads as draft status", async () => {
    const upload = await mockApi.saveUpload({
      title: "Unit test upload",
      description: "Test description",
      category: "Product",
      visibility: "team",
    });
    expect(upload.status).toBe("draft");
  });

  it("returns wallet balance and transactions", async () => {
    const balance = await mockApi.getWalletBalance();
    const transactions = await mockApi.getTransactions();

    expect(balance).toMatchObject({
      platformCoins: expect.any(Number),
      giftCoins: expect.any(Number),
    });
    expect(balance.platformCoins).toBeGreaterThanOrEqual(0);
    expect(balance.giftCoins).toBeGreaterThanOrEqual(0);
    expect(Array.isArray(transactions)).toBe(true);
    expect(transactions.length).toBeGreaterThan(0);
    expect(transactions[0]).toHaveProperty("coins");
  });

  it("returns trending tags and public profile", async () => {
    const tags = await mockApi.getTrendingTags();
    const profile = await mockApi.getPublicProfile("creator");

    expect(Array.isArray(tags)).toBe(true);
    expect(tags.length).toBeGreaterThan(0);
    expect(tags[0].startsWith("#")).toBe(true);
    expect(profile).toBeTruthy();
    expect(profile.username).toBe("creator");
    expect(Array.isArray(profile.posts)).toBe(true);
  });

  it("propagates subscribersOnly and studio metadata when publishing an upload", async () => {
    const upload = await mockApi.saveUpload({
      title: "VIP Post",
      description: "Exclusive content",
      category: "Product",
      visibility: "public",
      subscribersOnly: true,
      audio: "lofi",
      locationTag: "Lagos",
      filter: "vintage",
      captions: [{ time: "0:00", text: "Hello VIPs" }],
    });
    const published = await mockApi.publishUpload(upload.id, { subscribersOnly: true });
    expect(published?.status).toBe("published");
    expect(published?.subscribersOnly).toBe(true);

    const feed = await mockApi.getFeed();
    const created = feed.find((p) => p.caption === "Exclusive content");
    expect(created).toBeTruthy();
    expect(created.subscribersOnly).toBe(true);
    expect(created.soundId).toBe("lofi");
    expect(created.locationTag).toBe("Lagos");
  });

  it("returns saved, liked, and reposted posts for profile tabs", async () => {
    const feed = await mockApi.getFeed();
    const target = feed[0];
    if (!target.bookmarked) await mockApi.toggleBookmark(target.id);
    if (!target.liked) await mockApi.toggleLike(target.id);
    await mockApi.repostPost(target.id);

    const [saved, liked, reposts] = await Promise.all([
      mockApi.getSavedPosts(),
      mockApi.getLikedPosts(),
      mockApi.getRepostedPosts(),
    ]);
    expect(saved.some((p) => p.id === target.id)).toBe(true);
    expect(liked.some((p) => p.id === target.id)).toBe(true);
    expect(reposts.some((p) => p.repostOf === target.id)).toBe(true);
  });

  it("returns dynamic date labels, top posts, and demographics in creator analytics", async () => {
    const analytics = await mockApi.getCreatorAnalytics(7);
    expect(analytics.dateRange?.startLabel).toBeTruthy();
    expect(analytics.dateRange?.endLabel).toBeTruthy();
    expect(analytics.chartLabels.length).toBe(analytics.chartData.length);
    expect(Array.isArray(analytics.topPosts)).toBe(true);
    expect(Array.isArray(analytics.demographics?.topLocations)).toBe(true);
    expect(analytics.demographics?.engagement).toHaveProperty("activeSubscribers");
  });

  it("supports 24-hour stories, reactions, and co-author invites", async () => {
    const story = await mockApi.createStory({ caption: "Studio BTS" });
    expect(story.id).toBeTruthy();
    await mockApi.viewStory(story.id);
    await mockApi.reactStory(story.id, "🔥");
    const stories = await mockApi.getStories();
    const found = stories.find((s) => s.id === story.id);
    expect(found?.viewedByMe).toBe(true);
    expect(found?.reactions?.some((r) => r.emoji === "🔥")).toBe(true);

    const invites = await mockApi.getCoAuthorInvites();
    expect(invites.length).toBeGreaterThan(0);
    const updated = await mockApi.respondCoAuthorInvite(invites[0].id, "accepted");
    expect(updated.status).toBe("accepted");
  });

  it("supports livestreams, audio spaces, live gifts, and co-host requests", async () => {
    const room = await mockApi.createLiveRoom({ title: "Audio Q&A", mode: "audio", category: "Tech" });
    expect(room.mode).toBe("audio");
    await mockApi.sendLiveMessage(room.id, { text: "Sent Spark!", giftCoins: 20, giftName: "Spark" });
    await mockApi.requestLiveCohost(room.id);
    const fetched = await mockApi.getLiveRoom(room.id);
    expect(fetched.totalGiftsCoins).toBe(20);
    expect(fetched.cohostRequests.length).toBeGreaterThan(0);
    await mockApi.respondLiveCohost(room.id, fetched.cohostRequests[0].id, "accepted");
    await mockApi.endLiveRoom(room.id);
    const ended = await mockApi.getLiveRoom(room.id);
    expect(ended.status).toBe("ended");
  });

  it("supports message editing, forwarding, call logs, and locked DM PPV unlock", async () => {
    const convs = await mockApi.getConversations();
    const chatId = convs[0].id;
    const sent = await mockApi.sendMessage(chatId, "Original text", null, { ppvPriceCoins: 15 });
    const edited = await mockApi.editMessage(chatId, sent.id, "Edited text");
    expect(edited?.text).toBe("Edited text");
    expect(edited?.editedAt).toBeTruthy();

    const unlocked = await mockApi.unlockPpvMessage(chatId, sent.id, 15);
    expect(unlocked.unlocked).toBe(true);

    const forwarded = await mockApi.forwardMessage(chatId, edited);
    expect(forwarded.forwardedFromId).toBe(sent.id);

    const callLog = await mockApi.logCallMessage(chatId, { callType: "video", status: "completed", durationSec: 125 });
    expect(callLog.isCallLog).toBe(true);
  });

  it("supports paid 1:1 calls, verification review, and automated admin payouts", async () => {
    const booking = await mockApi.bookPaidCallSession({
      creatorId: "creator-maya",
      creatorUsername: "mayalin",
      coins: 50,
      callType: "video",
      minutes: 15,
    });
    expect(booking.booked).toBe(true);

    const verReq = await mockApi.submitVerificationRequest({
      fullName: "Alex Demo",
      category: "Tech & AI",
      portfolioUrl: "https://ubirt.ai/@alexdemo",
      notes: "Original tutorials",
    });
    expect(verReq.status).toBe("pending");
    await mockApi.reviewVerificationRequest(verReq.id, { status: "approved", note: "Verified" });
    const myVer = await mockApi.getMyVerificationRequest();
    expect(myVer?.status).toBe("approved");

    const payouts = await mockApi.getAdminWithdrawals("pending");
    expect(payouts.length).toBeGreaterThan(0);
    const disbursed = await mockApi.disburseWithdrawal(payouts[0].id, { action: "approve", provider: "paystack" });
    expect(disbursed.status).toBe("approved");
    expect(disbursed.reference).toContain("paystack");
  });

  it("supports multi-thread streaming AI co-pilot, streaks, quest coin claims, leaderboards, and Not Interested ranking", async () => {
    const thread = await mockApi.createAiThread("Growth Plan");
    const chunks = [];
    const res = await mockApi.askAiInThread(thread.id, "Plan my next 3 reels", {
      creatorContext: { followers: 2400, views: 88000, engagementRate: 7.2, topPosts: [{ title: "AI Hook" }] },
      onChunk: (partial) => chunks.push(partial),
    });
    expect(chunks.length).toBeGreaterThan(1);
    expect(res.botMsg.text).toContain("2400 followers");

    const checkIn = await mockApi.checkInDailyStreak();
    expect(checkIn.count).toBeGreaterThan(0);

    const claim = await mockApi.claimQuestReward("q-unit-test", 25);
    expect(claim.claimed).toBe(true);

    const boards = await mockApi.getWeeklyLeaderboards();
    expect(boards.topCreators.length).toBeGreaterThan(0);
    expect(boards.topSupporters.length).toBeGreaterThan(0);

    const beforeFeed = await mockApi.getFeed();
    const target = beforeFeed[0];
    await mockApi.markPostNotInterested(target);
    const afterFeed = await mockApi.getFeed();
    expect(afterFeed.some((p) => p.id === target.id)).toBe(false);
  });

  it("supports moderation target previews, enforcement actions (warned/content_hidden/user_suspended), and withdrawal mark_paid/reject", async () => {
    const pending = await mockApi.getModerationQueue("pending");
    expect(pending.length).toBeGreaterThanOrEqual(3);

    const postReport = pending.find((r) => r.targetType === "post");
    const commentReport = pending.find((r) => r.targetType === "comment");
    const userReport = pending.find((r) => r.targetType === "user");

    expect(postReport?.targetPreview?.kind).toBe("post");
    expect(commentReport?.targetPreview?.kind).toBe("comment");
    expect(userReport?.targetPreview?.kind).toBe("profile");

    // Hide reported post and verify it disappears from feed
    await mockApi.reviewReport(postReport.id, {
      status: "reviewed",
      resolutionNote: "Undisclosed promo hidden",
      actionTaken: "content_hidden",
    });
    const feedAfterHide = await mockApi.getFeed();
    expect(feedAfterHide.some((p) => p.id === postReport.targetId)).toBe(false);

    // Warn on comment report and suspend reported profile
    await mockApi.reviewReport(commentReport.id, {
      status: "reviewed",
      resolutionNote: "Spam warning sent",
      actionTaken: "warned",
    });
    await mockApi.reviewReport(userReport.id, {
      status: "reviewed",
      resolutionNote: "Impersonation confirmed",
      actionTaken: "user_suspended",
    });

    const reviewed = await mockApi.getModerationQueue("reviewed");
    expect(reviewed.some((r) => r.id === postReport.id && r.actionTaken === "content_hidden")).toBe(true);
    expect(reviewed.some((r) => r.id === commentReport.id && r.actionTaken === "warned")).toBe(true);
    const suspendedRow = reviewed.find((r) => r.id === userReport.id);
    expect(suspendedRow?.actionTaken).toBe("user_suspended");
    expect(suspendedRow?.targetPreview?.suspendedAt).toBeTruthy();

    // Verify withdrawal mark_paid transition from approved -> paid
    const approvedWithdrawals = await mockApi.getAdminWithdrawals("approved");
    expect(approvedWithdrawals.length).toBeGreaterThan(0);
    const paidRes = await mockApi.disburseWithdrawal(approvedWithdrawals[0].id, {
      action: "mark_paid",
      reference: "BANK-SETTLE-9988",
    });
    expect(paidRes.status).toBe("paid");
    expect(paidRes.reference).toBe("BANK-SETTLE-9988");
    expect(paidRes.paidAt).toBeTruthy();

    const paidList = await mockApi.getAdminWithdrawals("paid");
    expect(paidList.some((w) => w.id === approvedWithdrawals[0].id && w.paidAt)).toBe(true);
  });
});

