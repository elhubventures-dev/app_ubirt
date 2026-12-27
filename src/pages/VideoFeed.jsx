import { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useFeed, useFeedComments } from "@/hooks/useFeed";
import CommentsSheet from "@/components/feed/CommentsSheet";
import ShareSheet from "@/components/feed/ShareSheet";
import ReportSheet from "@/components/safety/ReportSheet";
import { dataProvider } from "@/api/dataProvider";
import { useAuth } from "@/lib/AuthContext";
import MuxPlayer from "@mux/mux-player-react";
import { useToast } from "@/components/ui/use-toast";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { motion, AnimatePresence } from "framer-motion";
import { getPreference } from "@/lib/preferences";
import { isImagePost } from "@/lib/media";
import NotificationBell from "@/components/layout/NotificationBell";
import MentionText from "@/components/feed/MentionText";
import VerifiedBadge from "@/components/profile/VerifiedBadge";
import PollCard from "@/components/discovery/PollCard";
import GiftAnimation from "@/components/monetization/GiftAnimation";
import { calculateGiftSplit } from "@/lib/giftSplit";
import { hapticLike, hapticGift } from "@/lib/haptics";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import PullToRefreshIndicator from "@/components/mobile/PullToRefreshIndicator";
import FeedLoadingShell from "@/components/feed/FeedLoadingShell";

function VideoPost({
  post,
  isVisible,
  onLike,
  onBookmark,
  onUnlockPpv,
  setExpandedPostId,
  isMutating,
  onAutoScroll,
  setOptionsPostId,
  setGiftPostId,
}) {
  const videoRef = useRef(null);
  const viewedRef = useRef(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [showPlayOverlay, setShowPlayOverlay] = useState(false);
  const [carouselIdx, setCarouselIdx] = useState(0);
  const [unlockingPpv, setUnlockingPpv] = useState(false);
  const profileSlug = post.username || post.author;

  const carouselSlides = Array.isArray(post.media_urls) && post.media_urls.length > 1 ? post.media_urls : null;
  const isPpvLocked = Boolean(post.ppvPriceCoins > 0 && !post.ppvUnlocked);

  useEffect(() => {
    if (isVisible && post.id && !viewedRef.current) {
      viewedRef.current = true;
      dataProvider.recordVideoView(post.id).catch(() => {});
    }
  }, [isVisible, post.id]);

  useEffect(() => {
    if (!videoRef.current) return;
    const autoplayEnabled = getPreference("autoplay", true);
    if (isVisible && autoplayEnabled && !isPpvLocked && !post.locked) {
      if (typeof post.trimStart === "number" && post.trimStart > 0) {
        try {
          videoRef.current.currentTime = post.trimStart;
        } catch {
          // ignore
        }
      }
      videoRef.current.play().catch(() => {});
      setIsPlaying(true);
    } else {
      videoRef.current.pause();
      videoRef.current.currentTime = post.trimStart || 0;
      setIsPlaying(false);
    }
  }, [isVisible, isPpvLocked, post.locked, post.trimStart]);

  const handleVideoEnded = () => {
    dataProvider.recordWatchCompletion?.(post, 1).catch(() => {});
    if (onAutoScroll) onAutoScroll();
  };

  // Handle double tap to like & single tap to play/pause
  const [showHeart, setShowHeart] = useState(false);
  const clickTimeout = useRef(null);
  const handleTap = (e) => {
    e.preventDefault();
    if (clickTimeout.current) {
      clearTimeout(clickTimeout.current);
      clickTimeout.current = null;
      if (!post.liked) {
        onLike(post.id);
      }
      setShowHeart(true);
      setTimeout(() => setShowHeart(false), 800);
    } else {
      clickTimeout.current = setTimeout(() => {
        clickTimeout.current = null;
        if (videoRef.current) {
          if (isPlaying) {
            videoRef.current.pause();
            setIsPlaying(false);
          } else {
            videoRef.current.play();
            setIsPlaying(true);
          }
          setShowPlayOverlay(true);
          setTimeout(() => setShowPlayOverlay(false), 600);
        }
      }, 250);
    }
  };

  const hasMedia = Boolean(post.media_url || carouselSlides);
  const showAsImage = isImagePost(post) && !carouselSlides;
  const isDuetSplit = post.remixType === "duet" && post.remixSource?.media_url;

  return (
    <div className="relative w-full h-[100dvh] bg-black snap-start flex justify-center items-center overflow-hidden">
      {/* Media Background */}
      {hasMedia ? (
        isDuetSplit ? (
          <div className="w-full h-full grid grid-cols-2 bg-black" onClick={handleTap}>
            <div className="relative h-full overflow-hidden border-r border-white/15">
              {post.media_type === "video" ? (
                <video ref={videoRef} src={post.media_url} className="w-full h-full object-cover" muted playsInline onEnded={handleVideoEnded} />
              ) : (
                <img src={post.media_url} alt="Duet response" className="w-full h-full object-cover" />
              )}
              <span className="absolute top-24 left-2 px-2 py-0.5 rounded-full bg-black/60 text-[10px] font-bold text-white">
                @{profileSlug}
              </span>
            </div>
            <div className="relative h-full overflow-hidden">
              <img src={post.remixSource.media_url} alt="Original post" className="w-full h-full object-cover" />
              <span className="absolute top-24 right-2 px-2 py-0.5 rounded-full bg-violet-600/80 text-[10px] font-bold text-white">
                @{post.remixSource.username}
              </span>
            </div>
          </div>
        ) : carouselSlides ? (
          <div className="w-full h-full relative" onClick={handleTap}>
            <img src={carouselSlides[carouselIdx]} alt={`Slide ${carouselIdx + 1}`} className="w-full h-full object-cover" />
            {carouselIdx > 0 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCarouselIdx((i) => Math.max(0, i - 1));
                }}
                className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/50 text-white flex items-center justify-center"
              >
                <span className="material-symbols-outlined">chevron_left</span>
              </button>
            )}
            {carouselIdx < carouselSlides.length - 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCarouselIdx((i) => Math.min(carouselSlides.length - 1, i + 1));
                }}
                className="absolute right-16 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/50 text-white flex items-center justify-center"
              >
                <span className="material-symbols-outlined">chevron_right</span>
              </button>
            )}
            <div className="absolute top-24 right-4 z-20 px-2.5 py-1 rounded-full bg-black/60 text-[11px] font-bold text-white">
              {carouselIdx + 1} / {carouselSlides.length}
            </div>
            <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-20 flex gap-1.5">
              {carouselSlides.map((_, idx) => (
                <span key={idx} className={`h-1.5 rounded-full transition-all ${idx === carouselIdx ? "w-5 bg-white" : "w-1.5 bg-white/40"}`} />
              ))}
            </div>
          </div>
        ) : showAsImage ? (
          <img src={post.media_url} alt="Post media" className="w-full h-full object-cover" onClick={handleTap} />
        ) : post.mux_playback_id ? (
          <div onClick={handleTap} className="w-full h-full overflow-hidden relative">
            <MuxPlayer
              ref={videoRef}
              playbackId={post.mux_playback_id}
              className="w-full h-full object-cover absolute inset-0 scale-[1.01]"
              loop={false}
              muted
              autoPlay="muted"
              onEnded={handleVideoEnded}
              streamType="on-demand"
              style={{ "--controls": "none", "--media-object-fit": "cover" }}
            />
          </div>
        ) : (
          <video
            ref={videoRef}
            src={post.media_url}
            poster={post.coverUrl || undefined}
            className="w-full h-full object-cover"
            loop={false}
            muted
            playsInline
            onClick={handleTap}
            onTimeUpdate={(e) => {
              if (typeof post.trimEnd === "number" && post.trimEnd > 0 && e.currentTarget.currentTime >= post.trimEnd) {
                e.currentTarget.pause();
                handleVideoEnded();
              }
            }}
            onEnded={handleVideoEnded}
          />
        )
      ) : (
        <div className="w-full h-full bg-gradient-to-br from-slate-900 to-slate-800 flex items-center justify-center" onClick={handleTap}>
          <p className="text-slate-500 font-medium tracking-widest uppercase">No Media</p>
        </div>
      )}

      {post.locked ? (
        <div className="absolute inset-0 z-20 bg-black/75 backdrop-blur-md flex flex-col items-center justify-center px-8 text-center pointer-events-auto">
          <span className="material-symbols-outlined text-violet-400 text-[48px] mb-3">lock</span>
          <p className="text-white font-bold text-lg">Subscribers only</p>
          <p className="text-slate-400 text-sm mt-2">Subscribe to @{profileSlug} to unlock this post.</p>
          <Link to={`/user/${profileSlug}`} className="mt-4 px-6 py-2.5 rounded-full bg-violet-600 text-white font-semibold text-sm">
            View profile
          </Link>
        </div>
      ) : isPpvLocked ? (
        <div className="absolute inset-0 z-20 bg-black/80 backdrop-blur-lg flex flex-col items-center justify-center px-8 text-center pointer-events-auto">
          <div className="w-16 h-16 rounded-full bg-amber-500/20 border border-amber-500/40 flex items-center justify-center mb-3">
            <span className="material-symbols-outlined text-amber-400 text-[34px]">monetization_on</span>
          </div>
          <p className="text-white font-bold text-lg">Pay-Per-View Exclusive</p>
          <p className="text-slate-300 text-sm mt-1">
            Unlock this post from @{profileSlug} forever for <span className="text-amber-400 font-bold">{post.ppvPriceCoins} coins</span>.
          </p>
          <button
            type="button"
            disabled={unlockingPpv}
            onClick={async () => {
              setUnlockingPpv(true);
              try {
                await onUnlockPpv?.(post);
              } finally {
                setUnlockingPpv(false);
              }
            }}
            className="mt-5 px-6 py-3 rounded-full bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm shadow-lg disabled:opacity-50"
          >
            {unlockingPpv ? "Unlocking..." : `Unlock for ${post.ppvPriceCoins} coins`}
          </button>
        </div>
      ) : null}

      {/* Double Tap Heart Animation */}
      <AnimatePresence>
        {showHeart && (
          <motion.div
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1.5, opacity: 1 }}
            exit={{ scale: 2, opacity: 0 }}
            transition={{ duration: 0.4 }}
            className="absolute z-10 pointer-events-none text-red-500 flex items-center justify-center"
          >
            <span className="material-symbols-outlined fill-1" style={{ fontSize: "120px" }}>favorite</span>
          </motion.div>
        )}
        
        {/* Play/Pause Overlay */}
        {showPlayOverlay && (
          <motion.div
            initial={{ scale: 1.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 0.8 }}
            exit={{ scale: 0.5, opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="absolute z-10 pointer-events-none text-white flex items-center justify-center bg-black/30 rounded-full p-4"
          >
            <span className="material-symbols-outlined" style={{ fontSize: "64px" }}>
              {isPlaying ? "play_arrow" : "pause"}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Overlays */}
      <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/80 pointer-events-none" />

      {/* Info Area (Bottom Left) */}
      <div className="absolute bottom-24 left-4 right-20 pb-4 pointer-events-auto">
        {post.remixType && post.remixSource?.username ? (
          <p className="text-violet-300 text-xs mb-1 flex items-center gap-1 font-semibold">
            <span className="material-symbols-outlined text-[14px]">splitscreen</span>
            {post.remixType.toUpperCase()} with @{post.remixSource.username}
          </p>
        ) : null}
        {post.repostOf && post.originalUsername ? (
          <p className="text-slate-300 text-xs mb-1 flex items-center gap-1">
            <span className="material-symbols-outlined text-[14px]">repeat</span>
            Repost from @{post.originalUsername}
          </p>
        ) : null}
        {post.isPromoted ? (
          <p className="text-amber-400 text-[10px] font-bold uppercase tracking-wider mb-1">Promoted</p>
        ) : null}
        <Link to={`/user/${profileSlug}`} className="text-white font-bold text-lg drop-shadow-md hover:underline inline-flex items-center gap-1">
          @{profileSlug}
          {post.authorVerified ? <VerifiedBadge /> : null}
        </Link>
        <p className="text-slate-200 text-sm mt-1 drop-shadow-md line-clamp-3">
          <MentionText text={post.caption} />
        </p>
        {post.coAuthorUsername ? (
          <p className="text-xs text-violet-300 mt-1">
            with{" "}
            <Link to={`/user/${post.coAuthorUsername}`} onClick={(e) => e.stopPropagation()} className="font-semibold hover:underline">
              @{post.coAuthorUsername}
            </Link>
          </p>
        ) : null}
        {post.locationTag ? (
          <Link
            to={`/explore/location/${encodeURIComponent(post.locationTag)}`}
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-0.5 text-xs text-emerald-400 mt-1 hover:underline"
          >
            <span className="material-symbols-outlined text-[14px]">location_on</span>
            {post.locationTag}
          </Link>
        ) : null}
        {post.soundId ? (
          <Link
            to={`/sound/${post.soundId}`}
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-0.5 text-xs text-violet-400 mt-1 hover:underline"
          >
            <span className="material-symbols-outlined text-[14px]">music_note</span>
            Sound
          </Link>
        ) : null}
        {post.poll ? <PollCard postId={post.id} poll={post.poll} compact /> : null}
        {post.tags && post.tags.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-2">
            {post.tags.map((tag, i) => (
              <Link key={i} to={`/tag/${tag.replace('#', '')}`} onClick={(e) => e.stopPropagation()} className="text-xs font-semibold text-[#3b82f6] drop-shadow-md hover:underline">{tag}</Link>
            ))}
          </div>
        )}
      </div>

      {/* Action Bar (Bottom Right) */}
      <div className="absolute bottom-28 right-4 flex flex-col items-center gap-6 pointer-events-auto">
        {/* Avatar */}
        <Link to={`/user/${profileSlug}`} className="w-12 h-12 rounded-full border-2 border-white overflow-hidden bg-slate-800 transition-transform active:scale-90">
          <img src={`https://api.dicebear.com/9.x/notionists/svg?seed=${profileSlug}`} alt="Avatar" className="w-full h-full object-cover" />
        </Link>

        {/* Like */}
        <button type="button" onClick={() => onLike(post.id)} disabled={isMutating} className="flex flex-col items-center gap-1 group transition-transform active:scale-90">
          <div className="w-10 h-10 rounded-full bg-white/10 backdrop-blur-md flex items-center justify-center text-white group-hover:bg-white/20">
            <span className={`material-symbols-outlined ${post.liked ? 'fill-1 text-red-500' : ''}`}>favorite</span>
          </div>
          <span className="text-white text-xs font-semibold drop-shadow-md">{post.likes}</span>
        </button>

        {/* Comment */}
        <button type="button" onClick={() => setExpandedPostId(post.id)} className="flex flex-col items-center gap-1 group transition-transform active:scale-90">
          <div className="w-10 h-10 rounded-full bg-white/10 backdrop-blur-md flex items-center justify-center text-white group-hover:bg-white/20">
            <span className="material-symbols-outlined fill-1">chat_bubble</span>
          </div>
          <span className="text-white text-xs font-semibold drop-shadow-md">{post.comments}</span>
        </button>

        {/* Bookmark */}
        <button type="button" onClick={() => onBookmark(post.id)} disabled={isMutating} className="flex flex-col items-center gap-1 group transition-transform active:scale-90">
          <div className="w-10 h-10 rounded-full bg-white/10 backdrop-blur-md flex items-center justify-center text-white group-hover:bg-white/20">
            <span className={`material-symbols-outlined ${post.bookmarked ? 'fill-1 text-yellow-400' : ''}`}>bookmark</span>
          </div>
          <span className="text-white text-xs font-semibold drop-shadow-md">{post.bookmarked ? "Saved" : "Save"}</span>
        </button>

        {/* Gift */}
        {!post.locked ? (
        <button onClick={() => setGiftPostId(post.id)} className="flex flex-col items-center gap-1 group transition-transform active:scale-90">
          <div className="w-10 h-10 rounded-full bg-white/10 backdrop-blur-md flex items-center justify-center text-amber-500 group-hover:bg-white/20">
            <span className="material-symbols-outlined fill-1">featured_seasonal_and_gifts</span>
          </div>
          <span className="text-white text-xs font-semibold drop-shadow-md">Gift</span>
        </button>
        ) : null}

        {/* More Options */}
        <button onClick={() => setOptionsPostId(post.id)} className="flex flex-col items-center gap-1 group transition-transform active:scale-90">
          <div className="w-10 h-10 rounded-full bg-white/10 backdrop-blur-md flex items-center justify-center text-white group-hover:bg-white/20">
            <span className="material-symbols-outlined fill-1">more_vert</span>
          </div>
        </button>
      </div>
    </div>
  );
}

export default function VideoFeed() {
  const { user, updateUserSession } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const targetPostId = searchParams.get("post");
  const [expandedPostId, setExpandedPostId] = useState("");
  const [optionsPostId, setOptionsPostId] = useState("");
  const [sharePostId, setSharePostId] = useState("");
  const [giftPostId, setGiftPostId] = useState("");
  const [giftAnimation, setGiftAnimation] = useState(null);
  const [reportTarget, setReportTarget] = useState(null);
  const [commentDraft, setCommentDraft] = useState("");
  const [activePostIndex, setActivePostIndex] = useState(0);
  const [feedType, setFeedType] = useState(() => sessionStorage.getItem("ubirt.feedTab") || "foryou");
  const scrolledToPostRef = useRef(null);
  const postRefs = useRef({});

  const {
    data: posts = [],
    isLoading,
    refetch,
    toggleLike,
    toggleBookmark,
    addComment,
    deleteComment,
    deletePost,
    sendGift,
    isMutating,
    isCommenting,
    isDeletingComment,
    isGifting,
  } = useFeed(feedType);
  const { data: targetPost, isLoading: isLoadingTarget } = useQuery({
    queryKey: ["feed-post", targetPostId],
    queryFn: () => dataProvider.getFeedPost(targetPostId),
    enabled: Boolean(targetPostId),
  });
  const displayPosts = useMemo(() => {
    if (!targetPostId) return posts;
    if (posts.some((p) => p.id === targetPostId)) return posts;
    if (targetPost) return [targetPost, ...posts];
    return posts;
  }, [posts, targetPost, targetPostId]);
  const isFeedReady = !isLoading && (!targetPostId || !isLoadingTarget);

  const { data: comments = [], isLoading: isLoadingComments } = useFeedComments(expandedPostId);
  const { toast } = useToast();
  const containerRef = useRef(null);
  const refreshFeed = useCallback(async () => {
    await refetch();
  }, [refetch]);
  const { offset: pullOffset, refreshing: isRefreshingFeed } = usePullToRefresh(containerRef, refreshFeed);

  useEffect(() => {
    if (!targetPostId || !isFeedReady || !displayPosts.length) return;
    if (scrolledToPostRef.current === `${feedType}:${targetPostId}`) return;

    const index = displayPosts.findIndex((p) => p.id === targetPostId);
    if (index === -1) {
      if (feedType === "following") {
        setFeedType("foryou");
      }
      return;
    }

    const jumpToPost = () => {
      const el = postRefs.current[targetPostId];
      if (el) {
        el.scrollIntoView({ behavior: "auto", block: "start" });
      } else if (containerRef.current) {
        containerRef.current.scrollTo({ top: index * window.innerHeight, behavior: "auto" });
      }
      setActivePostIndex(index);
      scrolledToPostRef.current = `${feedType}:${targetPostId}`;
      setSearchParams({}, { replace: true });
    };

    jumpToPost();
    const frame = requestAnimationFrame(() => {
      requestAnimationFrame(jumpToPost);
    });
    return () => cancelAnimationFrame(frame);
  }, [targetPostId, displayPosts, isFeedReady, feedType, setSearchParams]);

  useEffect(() => {
    if (!targetPostId) {
      scrolledToPostRef.current = null;
    }
  }, [targetPostId]);

  const handleAutoScroll = () => {
    if (!containerRef.current) return;
    const height = window.innerHeight;
    containerRef.current.scrollBy({ top: height, behavior: 'smooth' });
  };


  const handleScroll = () => {
    if (!containerRef.current) return;
    const scrollPos = containerRef.current.scrollTop;
    const windowHeight = window.innerHeight;
    const index = Math.round(scrollPos / windowHeight);
    if (index !== activePostIndex) {
      setActivePostIndex(index);
    }
  };

  const handleLike = async (postId) => {
    try {
      const wasLiked = displayPosts.find((p) => p.id === postId)?.liked;
      await toggleLike(postId);
      if (!wasLiked) hapticLike();
    } catch (error) {
      toast({ title: "Like failed", description: error.message, variant: "destructive" });
    }
  };

  const handleBookmark = async (postId) => {
    const wasSaved = displayPosts.find((p) => p.id === postId)?.bookmarked;
    try {
      await toggleBookmark(postId);
      toast({
        title: wasSaved ? "Removed from saved" : "Saved",
        description: wasSaved ? "Post removed from your saves." : "Post saved to your collection.",
      });
    } catch (error) {
      toast({ title: "Save failed", description: error.message, variant: "destructive" });
    }
  };

  if (!isFeedReady) return <FeedLoadingShell />;

  if (!displayPosts.length) return (
    <div className="w-full h-[100dvh] flex flex-col items-center justify-center bg-black px-6 text-center gap-4">
      {feedType === "following" ? (
        <>
          <span className="material-symbols-outlined text-[48px] text-slate-500">group</span>
          <p className="text-slate-200 font-semibold">Your Following feed is empty</p>
          <p className="text-slate-400 text-sm">Follow creators to see their posts here.</p>
          <Link to="/search" className="text-[#3b82f6] font-semibold hover:underline">Discover creators</Link>
        </>
      ) : (
        <>
          <p className="text-slate-300">No posts yet. Create the first upload draft.</p>
          <Link to="/upload" className="text-[#3b82f6] font-semibold hover:underline">Start creating</Link>
        </>
      )}
    </div>
  );

  return (
    <div className="relative w-full h-[100dvh] bg-black">
      <PullToRefreshIndicator offset={pullOffset} refreshing={isRefreshingFeed} />
      {/* Top Navigation Toggle */}
      <div className="absolute top-0 left-0 right-0 z-10 pt-12 pb-4 flex justify-center items-start gap-6 pointer-events-auto bg-gradient-to-b from-black/60 to-transparent">
        <Link
          to="/live"
          className="absolute top-12 left-4 flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-600/85 text-white text-[11px] font-bold shadow-md"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
          LIVE
        </Link>
        <div className="absolute top-12 right-4 pointer-events-auto">
          <NotificationBell variant="overlay" />
        </div>
        <button 
          onClick={() => {
            setFeedType("following");
            sessionStorage.setItem("ubirt.feedTab", "following");
          }}
          className={`text-lg font-bold transition-colors ${feedType === "following" ? "text-white drop-shadow-md" : "text-white/50"}`}
        >
          Following
          {feedType === "following" && <motion.div layoutId="feedTab" className="h-1 w-6 bg-white mx-auto rounded-full mt-1" />}
        </button>
        <button 
          onClick={() => {
            setFeedType("foryou");
            sessionStorage.setItem("ubirt.feedTab", "foryou");
          }}
          className={`text-lg font-bold transition-colors ${feedType === "foryou" ? "text-white drop-shadow-md" : "text-white/50"}`}
        >
          For You
          {feedType === "foryou" && <motion.div layoutId="feedTab" className="h-1 w-6 bg-white mx-auto rounded-full mt-1" />}
        </button>
      </div>

      {/* Scrollable Feed Container */}
      <div 
        ref={containerRef}
        onScroll={handleScroll}
        className="w-full h-full overflow-y-scroll snap-y snap-mandatory hide-scrollbar pb-20"
      >
        {displayPosts.map((post, index) => (
          <div
            key={post.id}
            ref={(el) => {
              if (el) postRefs.current[post.id] = el;
              else delete postRefs.current[post.id];
            }}
          >
            <VideoPost
              post={post}
              isVisible={index === activePostIndex}
              onLike={handleLike}
              onBookmark={handleBookmark}
              onUnlockPpv={async (target) => {
                try {
                  await dataProvider.unlockPpvPost(target.id, target.ppvPriceCoins);
                  await refetch();
                  toast({ title: "Post unlocked!", description: `Spent ${target.ppvPriceCoins} coins.` });
                } catch (err) {
                  toast({ title: "Unlock failed", description: err.message, variant: "destructive" });
                }
              }}
              setExpandedPostId={setExpandedPostId}
              isMutating={isMutating}
              onAutoScroll={handleAutoScroll}
              setOptionsPostId={setOptionsPostId}
              setGiftPostId={setGiftPostId}
            />
          </div>
        ))}
      </div>

      {/* Comments Panel (Slide Up) */}
      <AnimatePresence>
        {expandedPostId && (
          <CommentsSheet
            comments={comments}
            isLoading={isLoadingComments}
            commentDraft={commentDraft}
            onCommentDraftChange={setCommentDraft}
            isSubmitting={isCommenting}
            isDeleting={isDeletingComment}
            onClose={() => setExpandedPostId("")}
            onDeleteComment={async (commentId) => {
              try {
                await deleteComment({ postId: expandedPostId, commentId });
              } catch (error) {
                toast({ title: "Delete failed", description: error.message, variant: "destructive" });
              }
            }}
            onSubmit={async (e) => {
              e.preventDefault();
              const text = commentDraft.trim();
              if (!text) return;
              try {
                await addComment({ postId: expandedPostId, text });
                setCommentDraft("");
              } catch (error) {
                toast({ title: "Comment failed", description: error.message, variant: "destructive" });
              }
            }}
          />
        )}
      </AnimatePresence>

      {/* Options Sheet */}
      <AnimatePresence>
        {optionsPostId && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/60 z-40"
              onClick={() => setOptionsPostId("")}
            />
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="absolute bottom-0 left-0 right-0 h-[40dvh] bg-[#101822] rounded-t-3xl z-50 flex flex-col pointer-events-auto"
            >
              <div className="w-12 h-1.5 bg-white/20 rounded-full mx-auto my-3 shrink-0" />
              <div className="p-6 pt-2 flex flex-col gap-4">
                <h3 className="text-white font-bold text-lg border-b border-white/10 pb-3">Post Options</h3>
                
                {(() => {
                  const targetPost = displayPosts.find((p) => p.id === optionsPostId);
                  const isAuthor =
                    targetPost?.username === user?.username ||
                    targetPost?.userId === user?.id;

                  return (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setOptionsPostId("");
                          setSharePostId(optionsPostId);
                        }}
                        className="flex items-center gap-3 text-white hover:bg-white/5 p-4 rounded-2xl transition-colors font-semibold"
                      >
                        <span className="material-symbols-outlined">share</span> Share Post
                      </button>
                      {isAuthor ? (
                        <>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await dataProvider.promotePost(optionsPostId, 100);
                              toast({ title: "Post promoted", description: "Boosted for 24 hours with 100 coins." });
                              setOptionsPostId("");
                            } catch (err) {
                              toast({ title: "Promote failed", description: err.message, variant: "destructive" });
                            }
                          }}
                          className="flex items-center gap-3 text-amber-400 hover:bg-white/5 p-4 rounded-2xl transition-colors font-semibold"
                        >
                          <span className="material-symbols-outlined">campaign</span> Promote (100 coins)
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await dataProvider.pinPost(optionsPostId);
                              toast({ title: "Post pinned", description: "Shown first on your profile." });
                              setOptionsPostId("");
                            } catch (err) {
                              toast({ title: "Pin failed", description: err.message, variant: "destructive" });
                            }
                          }}
                          className="flex items-center gap-3 text-white hover:bg-white/5 p-4 rounded-2xl transition-colors font-semibold"
                        >
                          <span className="material-symbols-outlined">push_pin</span> Pin to profile
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await deletePost(optionsPostId);
                              toast({ title: "Post Deleted", description: "Your post has been removed." });
                              setOptionsPostId("");
                            } catch (err) {
                              toast({ title: "Delete Failed", description: err.message, variant: "destructive" });
                            }
                          }}
                          className="flex items-center gap-3 text-red-500 hover:bg-white/5 p-4 rounded-2xl transition-colors font-semibold"
                        >
                          <span className="material-symbols-outlined">delete</span> Delete Post
                        </button>
                        </>
                      ) : (
                        <>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await dataProvider.markPostNotInterested(targetPost);
                              await refetch();
                              toast({
                                title: "We'll show less like this",
                                description: "Updated your For You recommendations.",
                              });
                              setOptionsPostId("");
                            } catch (err) {
                              toast({ title: "Feedback failed", description: err.message, variant: "destructive" });
                            }
                          }}
                          className="flex items-center gap-3 text-slate-200 hover:bg-white/5 p-4 rounded-2xl transition-colors font-semibold"
                        >
                          <span className="material-symbols-outlined">visibility_off</span> Not interested
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReportTarget({ targetType: "post", targetId: optionsPostId });
                            setOptionsPostId("");
                          }}
                          className="flex items-center gap-3 text-red-500 hover:bg-white/5 p-4 rounded-2xl transition-colors font-semibold"
                        >
                          <span className="material-symbols-outlined">flag</span> Report Post
                        </button>
                        {targetPost?.userId && targetPost.userId !== user?.id ? (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await dataProvider.blockUser(targetPost.userId);
                                toast({ title: "User blocked", description: "You will no longer see their content." });
                                setOptionsPostId("");
                              } catch (err) {
                                toast({ title: "Block failed", description: err.message, variant: "destructive" });
                              }
                            }}
                            className="flex items-center gap-3 text-slate-300 hover:bg-white/5 p-4 rounded-2xl transition-colors font-semibold"
                          >
                            <span className="material-symbols-outlined">block</span> Block user
                          </button>
                        ) : null}
                        </>
                      )}
                    </>
                  );
                })()}

                  <button onClick={() => setOptionsPostId("")} className="mt-auto bg-white/10 text-white p-4 rounded-2xl font-bold hover:bg-white/20 transition-colors">
                    Cancel
                  </button>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>

      {/* Share Sheet */}
      <AnimatePresence>
        {sharePostId && (
          <ShareSheet
            post={displayPosts.find((p) => p.id === sharePostId)}
            onClose={() => setSharePostId("")}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {reportTarget && (
          <ReportSheet
            targetType={reportTarget.targetType}
            targetId={reportTarget.targetId}
            onSubmit={async (payload) => {
              await dataProvider.submitReport(payload);
              toast({ title: "Report submitted", description: "Thanks for helping keep UBIRT safe." });
            }}
            onClose={() => setReportTarget(null)}
          />
        )}
      </AnimatePresence>

        {/* Gift Sheet */}
        <AnimatePresence>
          {giftPostId && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-black/60 z-40"
                onClick={() => setGiftPostId("")}
              />
              <motion.div
                initial={{ y: "100%" }}
                animate={{ y: 0 }}
                exit={{ y: "100%" }}
                transition={{ type: "spring", damping: 25, stiffness: 200 }}
                className="absolute bottom-0 left-0 right-0 h-[50dvh] bg-[#101822] rounded-t-3xl z-50 flex flex-col pointer-events-auto"
              >
                <div className="w-12 h-1.5 bg-white/20 rounded-full mx-auto my-3 shrink-0" />
                <div className="p-6 pt-2 flex flex-col gap-4 h-full">
                  <div className="flex justify-between items-center border-b border-white/10 pb-3">
                    <div>
                      <h3 className="text-white font-bold text-lg">Send a Gift</h3>
                      <p className="text-[11px] text-slate-400 mt-1">Uses platform coins · Creators receive 80% as gift coins</p>
                    </div>
                    <div className="flex items-center gap-1 text-amber-400 font-bold bg-amber-400/10 px-3 py-1 rounded-full">
                       <span className="material-symbols-outlined text-sm">monetization_on</span>
                       {user?.coins?.toLocaleString() || "0"}
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-3 gap-3 overflow-y-auto">
                    {[
                      { id: "rose", name: "Rose", cost: 10, icon: "🌹" },
                      { id: "star", name: "Star", cost: 20, icon: "⭐" },
                      { id: "coffee", name: "Coffee", cost: 50, icon: "☕" },
                      { id: "heart", name: "Heart", cost: 100, icon: "💖" },
                      { id: "crown", name: "Crown", cost: 500, icon: "👑" },
                      { id: "rocket", name: "Rocket", cost: 1000, icon: "🚀" },
                      { id: "universe", name: "Universe", cost: 5000, icon: "🌌" },
                    ].map(gift => {
                      const { receiverAmount } = calculateGiftSplit(gift.cost);
                      return (
                      <button 
                        key={gift.id}
                        disabled={isGifting}
                        onClick={async () => {
                          try {
                            const result = await sendGift({ postId: giftPostId, amount: gift.cost });
                            if (updateUserSession && result.senderBalance != null) {
                              updateUserSession({ coins: result.senderBalance });
                            } else if (updateUserSession) {
                              updateUserSession({ coins: (user?.coins || 0) - gift.cost });
                            }
                            setGiftPostId("");
                            setGiftAnimation(gift);
                            hapticGift();
                            toast({
                              title: "Gift sent!",
                              description: `${gift.name} sent · Creator receives ${result.receiverAmount ?? receiverAmount} gift coins`,
                            });
                          } catch (err) {
                            toast({ title: "Failed", description: err.message, variant: "destructive" });
                          }
                        }}
                        className="flex flex-col items-center justify-center p-4 bg-white/5 rounded-2xl hover:bg-white/10 border border-transparent hover:border-amber-500/50 transition-all active:scale-95 disabled:opacity-50"
                      >
                         <span className="text-4xl mb-2">{gift.icon}</span>
                         <span className="text-xs font-bold text-white">{gift.name}</span>
                         <div className="flex items-center text-amber-500 text-[10px] font-bold mt-1">
                           <span className="material-symbols-outlined text-[12px] mr-0.5">monetization_on</span>
                           {gift.cost}
                         </div>
                         <p className="text-[9px] text-slate-500 mt-1">+{receiverAmount} to creator</p>
                      </button>
                    );
                    })}
                  </div>
  
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>

        <GiftAnimation gift={giftAnimation} onDone={() => setGiftAnimation(null)} />
      </div>
    );
  }
