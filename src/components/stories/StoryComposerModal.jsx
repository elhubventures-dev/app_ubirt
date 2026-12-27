import { useRef, useState } from "react";
import { motion } from "framer-motion";
import { dataProvider } from "@/api/dataProvider";
import { ALLOWED_MEDIA_ACCEPT, isAllowedVideoFile, validateMediaFile } from "@/lib/uploadPolicy";
import { useToast } from "@/components/ui/use-toast";
import { PrimaryButton } from "@/components/ui/PrimaryButton";

export default function StoryComposerModal({ onClose, onCreated }) {
  const { toast } = useToast();
  const fileRef = useRef(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [isVideo, setIsVideo] = useState(false);
  const [caption, setCaption] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handlePick = (e) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    try {
      validateMediaFile(selected);
      setFile(selected);
      setIsVideo(isAllowedVideoFile(selected));
      setPreview(URL.createObjectURL(selected));
    } catch (err) {
      toast({ title: "Invalid media", description: err.message, variant: "destructive" });
    }
  };

  const handlePublish = async () => {
    if (!file && !caption.trim()) {
      toast({ title: "Add media or text", description: "Pick a photo/video or write a status update.", variant: "destructive" });
      return;
    }
    setSubmitting(true);
    try {
      await dataProvider.createStory({ file, caption });
      toast({ title: "Story posted!", description: "Visible to your followers for 24 hours." });
      onCreated?.();
      onClose();
    } catch (err) {
      toast({ title: "Could not post story", description: err.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[260] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-sm bg-[#101822] border border-white/10 rounded-3xl overflow-hidden shadow-2xl flex flex-col"
      >
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between">
          <h3 className="text-base font-bold text-white">Add 24h Story</h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white p-1">
            <span className="material-symbols-outlined text-[22px]">close</span>
          </button>
        </div>

        <div className="p-4 space-y-4">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="w-full aspect-[9/12] max-h-72 rounded-2xl border-2 border-dashed border-white/15 bg-gradient-to-br from-[#1b273a] to-[#0d1420] overflow-hidden relative flex flex-col items-center justify-center gap-2 hover:border-[#3b82f6]/50 transition-colors"
          >
            {preview ? (
              isVideo ? (
                <video src={preview} controls playsInline className="w-full h-full object-cover" />
              ) : (
                <img src={preview} alt="Story preview" className="w-full h-full object-cover" />
              )
            ) : (
              <>
                <span className="material-symbols-outlined text-[40px] text-[#3b82f6]">add_photo_alternate</span>
                <span className="text-sm font-semibold text-slate-200">Choose Photo or Video</span>
                <span className="text-[11px] text-slate-400">Expires automatically after 24 hours</span>
              </>
            )}
          </button>
          <input ref={fileRef} type="file" accept={ALLOWED_MEDIA_ACCEPT} className="hidden" onChange={handlePick} />

          <input
            type="text"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Add a caption or status..."
            maxLength={180}
            className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#3b82f6]"
          />

          <PrimaryButton onClick={handlePublish} disabled={submitting} className="w-full py-3.5 rounded-full">
            {submitting ? "Posting Story..." : "Share to Story"}
          </PrimaryButton>
        </div>
      </motion.div>
    </div>
  );
}
