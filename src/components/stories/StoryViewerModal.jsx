import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { dataProvider } from "@/api/dataProvider";
import { useToast } from "@/components/ui/use-toast";

const STORY_REACTIONS = ["🔥", "❤️", "😂", "👏", "😮"];

export default function StoryViewerModal({ stories, initialIndex = 0, onClose, onUpdated }) {
  const { toast } = useToast();
  const [index, setIndex] = useState(initialIndex);
  const [replyText, setReplyText] = useState("");
  const [showViewers, setShowViewers] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);
  const [progress, setProgress] = useState(0);

  const story = stories[index];

  useEffect(() => {
    if (!story?.id) return;
    dataProvider.viewStory?.(story.id).catch(() => {});
    setProgress(0);
    setShowViewers(false);

    const interval = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          if (index < stories.length - 1) {
            setIndex((i) => i + 1);
          } else {
            onClose();
          }
          return 0;
        }
        return prev + 2;
      });
    }, 140);

    return () => clearInterval(interval);
  }, [story?.id, index, stories.length, onClose]);

  if (!story) return null;

  const handleReact = async (emoji) => {
    try {
      await dataProvider.reactStory(story.id, emoji);
      toast({ title: `Reacted ${emoji}`, description: `Sent to @${story.username}` });
      onUpdated?.();
    } catch (err) {
      toast({ title: "Reaction failed", description: err.message, variant: "destructive" });
    }
  };

  const handleReply = async (e) => {
    e.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed) return;
    setSendingReply(true);
    try {
      await dataProvider.replyToStory(story, trimmed);
      setReplyText("");
      toast({ title: "Reply sent", description: `Delivered to @${story.username}'s DMs.` });
    } catch (err) {
      toast({ title: "Reply failed", description: err.message, variant: "destructive" });
    } finally {
      setSendingReply(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[270] bg-black flex items-center justify-center">
      <div className="relative w-full max-w-md h-full sm:h-[92dvh] sm:rounded-3xl overflow-hidden bg-[#0a0f16] flex flex-col">
        {/* Progress Bars */}
        <div className="absolute top-3 left-3 right-3 flex gap-1 z-30">
          {stories.map((s, idx) => (
            <div key={s.id} className="h-1 flex-1 rounded-full bg-white/25 overflow-hidden">
              <div
                className="h-full bg-white transition-all duration-100"
                style={{ width: idx < index ? "100%" : idx === index ? `${progress}%` : "0%" }}
              />
            </div>
          ))}
        </div>

        {/* Header */}
        <div className="absolute top-6 left-3 right-3 flex items-center justify-between z-30">
          <div className="flex items-center gap-2.5">
            <img
              src={story.avatar || `https://api.dicebear.com/9.x/notionists/svg?seed=${story.username}`}
              alt={story.author}
              className="w-9 h-9 rounded-full border border-white/30 object-cover bg-slate-800"
            />
            <div>
              <p className="text-sm font-bold text-white leading-tight">{story.author}</p>
              <p className="text-[11px] text-slate-300">@{story.username} · 24h Story</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowViewers((v) => !v)}
              className="px-2.5 py-1 rounded-full bg-black/50 backdrop-blur-md text-xs text-white flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[15px]">visibility</span>
              {story.views?.length ?? 0}
            </button>
            <button type="button" onClick={onClose} className="p-1.5 rounded-full bg-black/50 text-white">
              <span className="material-symbols-outlined text-[22px]">close</span>
            </button>
          </div>
        </div>

        {/* Media + Tap Navigation */}
        <div className="flex-1 relative bg-black flex items-center justify-center">
          {story.mediaType === "video" ? (
            <video src={story.mediaUrl} autoPlay playsInline loop muted className="w-full h-full object-cover" />
          ) : (
            <img src={story.mediaUrl} alt={story.caption || "Story"} className="w-full h-full object-cover" />
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-black/80 pointer-events-none" />

          {/* Left/Right Tap Areas */}
          <button
            type="button"
            aria-label="Previous story"
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            className="absolute inset-y-20 left-0 w-1/3 z-20"
          />
          <button
            type="button"
            aria-label="Next story"
            onClick={() => (index < stories.length - 1 ? setIndex((i) => i + 1) : onClose())}
            className="absolute inset-y-20 right-0 w-1/3 z-20"
          />

          {story.caption && (
            <div className="absolute bottom-28 left-4 right-4 z-20 pointer-events-none">
              <p className="text-white text-sm font-medium bg-black/45 backdrop-blur-md rounded-2xl px-4 py-2.5">
                {story.caption}
              </p>
            </div>
          )}
        </div>

        {/* Reactions & Quick DM Reply */}
        <div className="absolute bottom-0 left-0 right-0 p-3 pb-[calc(1rem+env(safe-area-inset-bottom))] z-30 space-y-2.5">
          <div className="flex items-center justify-center gap-2">
            {STORY_REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => handleReact(emoji)}
                className="w-10 h-10 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-lg hover:scale-110 active:scale-95 transition-transform"
              >
                {emoji}
              </button>
            ))}
          </div>
          <form onSubmit={handleReply} className="flex items-center gap-2">
            <input
              type="text"
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder={`Reply to @${story.username}...`}
              className="flex-1 rounded-full bg-black/60 backdrop-blur-md border border-white/20 px-4 py-2.5 text-sm text-white placeholder-slate-300 focus:outline-none focus:border-[#3b82f6]"
            />
            <button
              type="submit"
              disabled={sendingReply || !replyText.trim()}
              className="w-10 h-10 rounded-full bg-[#3b82f6] text-white flex items-center justify-center disabled:opacity-40"
            >
              <span className="material-symbols-outlined text-[18px]">send</span>
            </button>
          </form>
        </div>

        {/* Viewer List Drawer */}
        {showViewers && (
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            className="absolute bottom-0 left-0 right-0 bg-[#101822] border-t border-white/15 rounded-t-3xl p-5 max-h-[55%] overflow-y-auto z-40"
          >
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-sm font-bold text-white">
                Viewers ({story.views?.length ?? 0}) · Reactions ({story.reactions?.length ?? 0})
              </h4>
              <button type="button" onClick={() => setShowViewers(false)} className="text-slate-400 hover:text-white">
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            {!(story.views?.length) ? (
              <p className="text-xs text-slate-400">No viewers yet.</p>
            ) : (
              <div className="space-y-2.5">
                {story.views.map((v) => (
                  <div key={v.id} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <img
                        src={`https://api.dicebear.com/9.x/notionists/svg?seed=${v.username}`}
                        alt={v.name}
                        className="w-7 h-7 rounded-full bg-slate-800"
                      />
                      <div>
                        <p className="font-semibold text-white">{v.name}</p>
                        <p className="text-slate-400">@{v.username}</p>
                      </div>
                    </div>
                    <span className="text-slate-500">Viewed</span>
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </div>
    </div>
  );
}
