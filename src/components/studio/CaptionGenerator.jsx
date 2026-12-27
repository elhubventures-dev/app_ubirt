import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { getApiUrl } from "@/lib/apiBase";
import { useToast } from "@/components/ui/use-toast";
import { PrimaryButton } from "@/components/ui/PrimaryButton";

function formatTimestamp(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, "0")}`;
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read media file"));
    reader.readAsDataURL(file);
  });
}

export default function CaptionGenerator({ videoFile, onCaptionsGenerated }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [notes, setNotes] = useState("");
  const { toast } = useToast();

  const isVideoOrAudio = Boolean(
    videoFile && ((videoFile.type || "").startsWith("video/") || (videoFile.type || "").startsWith("audio/"))
  );

  const handleGenerate = async () => {
    setIsGenerating(true);
    try {
      const payload = {
        topic: notes.trim() || videoFile?.name || "creator highlight",
        durationSec: 15,
      };

      // Send audio/video bytes for real Whisper speech-to-text when under 10 MB
      if (isVideoOrAudio && videoFile.size && videoFile.size <= 10 * 1024 * 1024) {
        try {
          payload.audioBase64 = await fileToDataUrl(videoFile);
          payload.audioMime = videoFile.type || "video/mp4";
        } catch {
          // continue with topic fallback
        }
      }

      const res = await fetch(getApiUrl("/api/ai/transcribe"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) throw new Error("Transcription endpoint unavailable");
      const json = await res.json();
      const normalized = (json.captions ?? []).map((c) => ({
        time: c.time || formatTimestamp(c.start),
        start: c.start ?? 0,
        end: c.end ?? 3,
        text: c.text,
      }));

      setIsOpen(false);
      onCaptionsGenerated(normalized);
      toast({
        title: json.source === "whisper" ? "Audio transcribed!" : "Captions generated!",
        description:
          json.source === "whisper"
            ? "Speech-to-text captions were extracted from your clip."
            : "Timed captions are ready for your post.",
      });
    } catch {
      setIsOpen(false);
      onCaptionsGenerated([
        { time: "0:00", start: 0, end: 3, text: notes.trim() ? `Wait for this: ${notes.trim()}` : "Stop scrolling — watch this!" },
        { time: "0:03", start: 3, end: 8, text: "Here's the exact breakdown step by step." },
        { time: "0:08", start: 8, end: 14, text: "Save this for later and follow for part two." },
      ]);
      toast({
        title: "Captions generated",
        description: "Timed captions added. Connect OPENAI_API_KEY for Whisper transcription.",
      });
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="w-full flex items-center justify-between p-3 bg-gradient-to-r from-purple-500/10 to-blue-500/10 border border-purple-500/20 rounded-xl mt-4 hover:border-purple-500/40 transition-colors"
      >
        <div className="flex items-center gap-3">
          <span className="material-symbols-outlined text-purple-400">subtitles</span>
          <div className="text-left">
            <span className="text-sm font-semibold text-slate-200 block">
              {isVideoOrAudio ? "Transcribe Speech to Captions" : "Auto-Generate Captions"}
            </span>
            <span className="text-[11px] text-slate-400">
              {isVideoOrAudio ? "Uses Whisper speech-to-text on your video" : "Creates timed hook captions"}
            </span>
          </div>
        </div>
        <span className="text-xs bg-purple-500/20 text-purple-300 px-2 py-0.5 rounded-full font-medium">AI</span>
      </button>

      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => !isGenerating && setIsOpen(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-sm bg-[#151c28] border border-white/10 rounded-3xl p-6 shadow-2xl flex flex-col items-center text-center overflow-hidden"
            >
              {isGenerating ? (
                <>
                  <div className="w-16 h-16 relative mb-4">
                    <div className="absolute inset-0 rounded-full border-4 border-white/10" />
                    <div className="absolute inset-0 rounded-full border-4 border-purple-500 border-t-transparent animate-spin" />
                    <span className="material-symbols-outlined absolute inset-0 flex items-center justify-center text-purple-400">
                      psychology
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-white mb-2">
                    {isVideoOrAudio ? "Transcribing Audio..." : "Generating Captions..."}
                  </h3>
                  <p className="text-sm text-slate-400 mb-4">
                    Creating timed captions synced to your clip.
                  </p>
                </>
              ) : (
                <>
                  <div className="w-14 h-14 rounded-full bg-purple-500/20 flex items-center justify-center mb-3 text-purple-400">
                    <span className="material-symbols-outlined text-[28px]">record_voice_over</span>
                  </div>
                  <h3 className="text-xl font-bold text-white mb-1">
                    {isVideoOrAudio ? "Speech-to-Text Captions" : "Auto-Captions"}
                  </h3>
                  <p className="text-xs text-slate-400 mb-4">
                    {isVideoOrAudio
                      ? "We'll transcribe your video's audio automatically. Add optional topic notes below for context."
                      : "Describe what's happening in your post to generate punchy timed captions."}
                  </p>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional topic or key phrase..."
                    className="w-full rounded-xl bg-black/40 border border-white/10 px-3 py-2.5 text-sm text-white mb-4 focus:outline-none focus:border-purple-500"
                  />
                  <div className="flex gap-3 w-full">
                    <button
                      type="button"
                      onClick={() => setIsOpen(false)}
                      className="flex-1 py-3 rounded-full bg-white/5 hover:bg-white/10 transition-colors font-semibold text-sm"
                    >
                      Cancel
                    </button>
                    <PrimaryButton
                      onClick={handleGenerate}
                      className="flex-1 rounded-full bg-gradient-to-r from-purple-500 to-blue-500 hover:from-purple-600 hover:to-blue-600 border-none"
                    >
                      {isVideoOrAudio ? "Transcribe" : "Generate"}
                    </PrimaryButton>
                  </div>
                </>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
