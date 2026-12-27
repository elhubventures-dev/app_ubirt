import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Capacitor } from "@capacitor/core";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/components/ui/use-toast";
import { dataProvider } from "@/api/dataProvider";
import { getAppBaseUrl, shareContent } from "@/lib/nativeShare";
import SendToChatSheet from "@/components/messages/SendToChatSheet";

export default function ShareSheet({ post, onClose }) {
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [showSendToChat, setShowSendToChat] = useState(false);
  const shareUrl = `${getAppBaseUrl()}/feed?post=${post?.id ?? ""}`;
  const shareText = post?.caption
    ? `Check out this post on UBIRT: ${post.caption.slice(0, 80)}`
    : "Check out this post on UBIRT";
  const isNative = Capacitor.isNativePlatform();

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast({ title: "Link copied", description: "Share it anywhere you like." });
      onClose();
    } catch {
      toast({ title: "Copy failed", variant: "destructive" });
    }
  };

  const nativeShare = async () => {
    try {
      const result = await shareContent({ title: "UBIRT", text: shareText, url: shareUrl });
      if (result?.copied) {
        toast({ title: "Link copied", description: "Share it anywhere you like." });
      }
      onClose();
    } catch (error) {
      if (error?.name !== "AbortError") {
        toast({ title: "Share failed", description: error.message, variant: "destructive" });
      }
    }
  };

  const handleRepost = async () => {
    if (!post?.id) return;
    try {
      await dataProvider.repostPost(post.id);
      queryClient.invalidateQueries({ queryKey: ["feed"] });
      toast({ title: "Reposted", description: "This post was added to your profile and feed." });
      onClose();
    } catch (error) {
      toast({ title: "Repost failed", description: error.message, variant: "destructive" });
    }
  };

  const startRemix = (remixType) => {
    onClose();
    navigate(remixType === "duet" ? "/create" : "/upload", {
      state: { remixSource: post, remixType },
    });
  };

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-black/60 z-40 backdrop-blur-sm"
      />
      <motion.div
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ type: "spring", damping: 25, stiffness: 200 }}
        className="absolute bottom-0 left-0 right-0 bg-[#101822] rounded-t-3xl z-50 flex flex-col shadow-2xl border-t border-white/10 p-6 pb-10"
      >
        <div className="w-12 h-1.5 bg-white/20 rounded-full mx-auto mb-5" />
        <h3 className="font-semibold text-lg text-white mb-4">Share & Remix</h3>

        {/* Remix / Duet / Stitch row */}
        <div className="grid grid-cols-3 gap-2.5 mb-4">
          <button
            type="button"
            onClick={() => startRemix("duet")}
            className="flex flex-col items-center gap-1.5 p-3 rounded-2xl bg-violet-500/15 border border-violet-500/30 hover:bg-violet-500/25 transition-colors"
          >
            <span className="material-symbols-outlined text-[24px] text-violet-300">splitscreen</span>
            <span className="text-xs font-bold text-white">Duet</span>
          </button>
          <button
            type="button"
            onClick={() => startRemix("stitch")}
            className="flex flex-col items-center gap-1.5 p-3 rounded-2xl bg-blue-500/15 border border-blue-500/30 hover:bg-blue-500/25 transition-colors"
          >
            <span className="material-symbols-outlined text-[24px] text-blue-300">content_cut</span>
            <span className="text-xs font-bold text-white">Stitch</span>
          </button>
          <button
            type="button"
            onClick={() => startRemix("remix")}
            className="flex flex-col items-center gap-1.5 p-3 rounded-2xl bg-pink-500/15 border border-pink-500/30 hover:bg-pink-500/25 transition-colors"
          >
            <span className="material-symbols-outlined text-[24px] text-pink-300">auto_awesome_motion</span>
            <span className="text-xs font-bold text-white">Remix</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => setShowSendToChat(true)}
            className="flex flex-col items-center gap-2 p-3.5 rounded-2xl bg-white/5 hover:bg-white/10 transition-colors"
          >
            <span className="material-symbols-outlined text-[26px] text-pink-400">send</span>
            <span className="text-xs font-semibold text-white">Send to chat</span>
          </button>
          <button
            type="button"
            onClick={nativeShare}
            className="flex flex-col items-center gap-2 p-3.5 rounded-2xl bg-white/5 hover:bg-white/10 transition-colors"
          >
            <span className="material-symbols-outlined text-[26px] text-[#3b82f6]">share</span>
            <span className="text-xs font-semibold text-white">{isNative ? "Share to…" : "Share"}</span>
          </button>
          <button
            type="button"
            onClick={handleRepost}
            className="flex flex-col items-center gap-2 p-3.5 rounded-2xl bg-white/5 hover:bg-white/10 transition-colors"
          >
            <span className="material-symbols-outlined text-[26px] text-violet-400">repeat</span>
            <span className="text-xs font-semibold text-white">Repost</span>
          </button>
          <button
            type="button"
            onClick={copyLink}
            className="flex flex-col items-center gap-2 p-3.5 rounded-2xl bg-white/5 hover:bg-white/10 transition-colors"
          >
            <span className="material-symbols-outlined text-[26px] text-emerald-400">link</span>
            <span className="text-xs font-semibold text-white">Copy link</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full py-3 rounded-xl bg-white/10 text-white font-semibold hover:bg-white/20"
        >
          Cancel
        </button>
      </motion.div>
      <AnimatePresence>
        {showSendToChat && (
          <SendToChatSheet post={post} onClose={() => { setShowSendToChat(false); onClose(); }} />
        )}
      </AnimatePresence>
    </>
  );
}
