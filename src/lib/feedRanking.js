/**
 * Personalized "For You" ranking engine.
 * Combines engagement velocity, follow affinity, active post promotions,
 * watch completion feedback, and "Not interested" suppression.
 */
export function rankForYouFeed(posts, context = {}) {
  const {
    followedSet = new Set(),
    notInterestedPostIds = new Set(),
    notInterestedCreators = new Set(),
    dislikedTags = new Set(),
    likedTags = new Map(),
    watchCompletionByTag = new Map(),
    promotedPostIds = new Set(),
  } = context;

  const now = Date.now();

  return (posts ?? [])
    .filter((post) => !notInterestedPostIds.has(post.id))
    .map((post) => {
      let score = 0;

      // 1. Base engagement score (likes + comments + views)
      const likes = Number(post.likes ?? 0);
      const comments = Number(post.comments ?? 0);
      const views = Math.max(1, Number(post.views ?? 1));
      const engagementRate = (likes * 2 + comments * 3) / Math.sqrt(views);
      score += Math.min(40, engagementRate * 4);

      // 2. Follow affinity boost
      const authorKey = String(post.username || post.author || "").toLowerCase();
      if (followedSet.has(authorKey) || (post.userId && followedSet.has(post.userId))) {
        score += 18;
      }

      // 3. Active post promotion boost
      if (post.isPromoted || promotedPostIds.has(post.id)) {
        score += 22;
      }

      // 4. Tag & watch-completion personalization
      const tags = (post.tags ?? []).map((t) => String(t).replace(/^#/, "").toLowerCase());
      for (const tag of tags) {
        if (likedTags.has(tag)) score += Math.min(12, likedTags.get(tag) * 3);
        if (watchCompletionByTag.has(tag)) {
          score += watchCompletionByTag.get(tag) * 15;
        }
        if (dislikedTags.has(tag)) {
          score -= 25;
        }
      }

      // 5. Creator "Not interested" penalty
      if (notInterestedCreators.has(authorKey) || (post.userId && notInterestedCreators.has(post.userId))) {
        score -= 40;
      }

      // 6. Freshness decay (if createdAt is present)
      if (post.createdAt) {
        const ageHours = Math.max(0, (now - new Date(post.createdAt).getTime()) / 3600000);
        score += Math.max(0, 14 - ageHours * 0.15);
      }

      return { post, score };
    })
    .sort((a, b) => b.score - a.score)
    .map((item) => item.post);
}
