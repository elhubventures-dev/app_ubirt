import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence } from "framer-motion";
import { dataProvider } from "@/api/dataProvider";
import { useAuth } from "@/lib/AuthContext";
import StoryComposerModal from "@/components/stories/StoryComposerModal";
import StoryViewerModal from "@/components/stories/StoryViewerModal";

export default function StoriesBar({ compact = false }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [showComposer, setShowComposer] = useState(false);
  const [viewerIndex, setViewerIndex] = useState(null);

  const { data: stories = [] } = useQuery({
    queryKey: ["stories"],
    queryFn: () => dataProvider.getStories(),
  });

  const refreshStories = () => queryClient.invalidateQueries({ queryKey: ["stories"] });

  return (
    <>
      <div className={`flex items-center gap-3 overflow-x-auto hide-scrollbar ${compact ? "py-1" : "py-1 -mx-4 px-4"}`}>
        {/* Add Story Button */}
        <button
          type="button"
          onClick={() => setShowComposer(true)}
          className="flex flex-col items-center gap-1.5 shrink-0 group"
        >
          <div className={`relative ${compact ? "w-12 h-12" : "w-16 h-16"} rounded-full p-[2px] bg-white/15 group-hover:bg-[#3b82f6]/60 transition-colors`}>
            <img
              src={user?.avatar || `https://api.dicebear.com/9.x/notionists/svg?seed=${user?.username || "me"}`}
              alt="Your story"
              className="w-full h-full rounded-full object-cover bg-slate-800 border-2 border-[#0a0f16]"
            />
            <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#3b82f6] text-white border-2 border-[#0a0f16] flex items-center justify-center">
              <span className="material-symbols-outlined text-[13px] font-bold">add</span>
            </span>
          </div>
          <span className="text-[10px] font-semibold text-slate-300 max-w-16 truncate">Add Story</span>
        </button>

        {/* Active 24h Stories */}
        {stories.map((story, idx) => (
          <button
            key={story.id}
            type="button"
            onClick={() => setViewerIndex(idx)}
            className="flex flex-col items-center gap-1.5 shrink-0 group"
          >
            <div
              className={`${compact ? "w-12 h-12" : "w-16 h-16"} rounded-full p-[2.5px] transition-transform group-active:scale-95 ${
                story.viewedByMe
                  ? "bg-slate-600/70"
                  : "bg-gradient-to-tr from-[#3b82f6] via-violet-500 to-pink-500 shadow-[0_0_12px_rgba(139,92,246,0.4)]"
              }`}
            >
              <img
                src={story.avatar || `https://api.dicebear.com/9.x/notionists/svg?seed=${story.username}`}
                alt={story.author}
                className="w-full h-full rounded-full object-cover bg-slate-800 border-2 border-[#0a0f16]"
              />
            </div>
            <span className="text-[10px] font-medium text-slate-300 max-w-16 truncate">{story.author}</span>
          </button>
        ))}
      </div>

      <AnimatePresence>
        {showComposer && (
          <StoryComposerModal onClose={() => setShowComposer(false)} onCreated={refreshStories} />
        )}
        {viewerIndex !== null && (
          <StoryViewerModal
            stories={stories}
            initialIndex={viewerIndex}
            onClose={() => setViewerIndex(null)}
            onUpdated={refreshStories}
          />
        )}
      </AnimatePresence>
    </>
  );
}
