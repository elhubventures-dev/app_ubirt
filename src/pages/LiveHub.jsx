import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { dataProvider } from "@/api/dataProvider";
import { useToast } from "@/components/ui/use-toast";
import { PrimaryButton } from "@/components/ui/PrimaryButton";

const CATEGORIES = ["General", "Tech", "Music", "Gaming", "Business", "Lifestyle", "Q&A"];

export default function LiveHub() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [filterMode, setFilterMode] = useState("all");
  const [showGoLive, setShowGoLive] = useState(false);
  const [title, setTitle] = useState("");
  const [mode, setMode] = useState("video");
  const [category, setCategory] = useState("General");
  const [isCreating, setIsCreating] = useState(false);

  const { data: rooms = [], isLoading, refetch } = useQuery({
    queryKey: ["live-rooms"],
    queryFn: () => dataProvider.getLiveRooms(),
    refetchInterval: 15_000,
  });

  const filteredRooms = rooms.filter((r) => (filterMode === "all" ? true : r.mode === filterMode));

  const handleGoLive = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      toast({ title: "Enter a room title", variant: "destructive" });
      return;
    }
    setIsCreating(true);
    try {
      const room = await dataProvider.createLiveRoom({
        title: title.trim(),
        mode,
        category,
      });
      queryClient.invalidateQueries({ queryKey: ["live-rooms"] });
      setShowGoLive(false);
      setTitle("");
      toast({
        title: mode === "audio" ? "Audio Space started!" : "You are live!",
        description: "Share your room or invite co-hosts on stage.",
      });
      navigate(`/live/${room.id}`);
    } catch (err) {
      toast({ title: "Could not start room", description: err.message, variant: "destructive" });
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#0a0f16] text-white pb-24 relative overflow-x-hidden">
      <div className="fixed top-[-10%] right-[-10%] w-[55%] h-[40%] bg-rose-500/10 blur-[120px] rounded-full pointer-events-none" />
      <div className="fixed bottom-0 left-[-15%] w-[50%] h-[40%] bg-violet-500/10 blur-[120px] rounded-full pointer-events-none" />

      <header className="sticky top-0 z-20 px-4 py-4 bg-[#101822]/85 backdrop-blur-xl border-b border-white/5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Link to="/" className="p-1.5 -ml-1.5 text-slate-300 hover:bg-white/5 rounded-full">
            <span className="material-symbols-outlined text-[22px]">arrow_back_ios</span>
          </Link>
          <div>
            <h1 className="text-base font-bold flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
              Live & Audio Spaces
            </h1>
            <p className="text-[11px] text-slate-400">{rooms.length} active right now</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowGoLive(true)}
          className="px-4 py-2 rounded-full bg-gradient-to-r from-rose-500 to-violet-600 text-xs font-bold text-white shadow-[0_0_15px_rgba(244,63,94,0.4)] hover:scale-105 transition-transform flex items-center gap-1.5"
        >
          <span className="material-symbols-outlined text-[16px]">podcasts</span>
          Go Live
        </button>
      </header>

      <div className="max-w-3xl mx-auto px-4 pt-4 space-y-5 relative z-10">
        {/* Mode filters */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex gap-2 bg-white/5 p-1 rounded-2xl border border-white/10">
            {[
              { id: "all", label: "All Live" },
              { id: "video", label: "Video Streams" },
              { id: "audio", label: "Audio Spaces" },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilterMode(item.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                  filterMode === item.id ? "bg-[#3b82f6] text-white" : "text-slate-400 hover:text-white"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => refetch()}
            className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-slate-300"
            title="Refresh"
          >
            <span className="material-symbols-outlined text-[18px]">refresh</span>
          </button>
        </div>

        {/* Rooms grid */}
        {isLoading ? (
          <div className="py-16 flex justify-center">
            <div className="w-8 h-8 rounded-full border-t-2 border-b-2 border-rose-500 animate-spin" />
          </div>
        ) : filteredRooms.length === 0 ? (
          <div className="text-center py-16 bg-white/5 border border-white/10 rounded-3xl px-6">
            <span className="material-symbols-outlined text-[44px] text-slate-500 mb-3">sensors_off</span>
            <h2 className="text-base font-bold text-white">No live rooms in this category yet</h2>
            <p className="text-xs text-slate-400 mt-1 mb-5">Start a video livestream or interactive audio space for your audience.</p>
            <PrimaryButton onClick={() => setShowGoLive(true)} className="rounded-full px-6">
              Start broadcasting
            </PrimaryButton>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {filteredRooms.map((room) => {
              const isAudio = room.mode === "audio";
              return (
                <Link
                  key={room.id}
                  to={`/live/${room.id}`}
                  className="group relative rounded-3xl overflow-hidden border border-white/10 bg-gradient-to-br from-[#141d2c] to-[#0d1420] p-5 hover:border-white/25 transition-all shadow-lg flex flex-col justify-between min-h-[190px]"
                >
                  <div className={`absolute -right-8 -top-8 w-32 h-32 rounded-full blur-3xl pointer-events-none ${isAudio ? "bg-violet-500/20" : "bg-rose-500/20"}`} />
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                          isAudio
                            ? "bg-violet-500/20 text-violet-300 border border-violet-500/30"
                            : "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full animate-pulse ${isAudio ? "bg-violet-400" : "bg-rose-400"}`} />
                        {isAudio ? "Audio Space" : "Live Video"}
                      </span>
                      <div className="flex items-center gap-2 text-xs text-slate-300">
                        <span className="inline-flex items-center gap-1 bg-black/40 px-2 py-0.5 rounded-full">
                          <span className="material-symbols-outlined text-[13px]">visibility</span>
                          {room.viewerCount ?? 1}
                        </span>
                        {room.totalGiftsCoins > 0 && (
                          <span className="inline-flex items-center gap-0.5 bg-amber-500/15 text-amber-300 px-2 py-0.5 rounded-full font-semibold">
                            <span className="material-symbols-outlined text-[13px]">featured_seasonal_and_gifts</span>
                            {room.totalGiftsCoins}
                          </span>
                        )}
                      </div>
                    </div>

                    <h3 className="text-base font-bold text-white leading-snug group-hover:text-[#60a5fa] transition-colors line-clamp-2">
                      {room.title}
                    </h3>
                    <span className="inline-block mt-1.5 text-[11px] text-slate-400 bg-white/5 px-2 py-0.5 rounded-md">
                      {room.category || "General"}
                    </span>
                  </div>

                  <div className="mt-5 pt-3 border-t border-white/10 flex items-center justify-between">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={room.hostAvatar || `https://api.dicebear.com/9.x/notionists/svg?seed=${room.hostUsername || "host"}`}
                        alt=""
                        className="w-8 h-8 rounded-full object-cover border border-white/20 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{room.hostName}</p>
                        <p className="text-[10px] text-slate-400 truncate">@{room.hostUsername}</p>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-[#3b82f6] group-hover:translate-x-0.5 transition-transform flex items-center gap-0.5">
                      Join
                      <span className="material-symbols-outlined text-[16px]">chevron_right</span>
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* Go Live Modal */}
      <AnimatePresence>
        {showGoLive && (
          <div className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-4">
            <motion.form
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 24 }}
              onSubmit={handleGoLive}
              className="w-full max-w-md bg-[#101822] border border-white/10 rounded-3xl p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold">Start a Live Broadcast</h2>
                <button
                  type="button"
                  onClick={() => setShowGoLive(false)}
                  className="p-1.5 rounded-full text-slate-400 hover:bg-white/10"
                >
                  <span className="material-symbols-outlined text-[20px]">close</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode("video")}
                  className={`p-3 rounded-2xl border text-left transition-all ${
                    mode === "video"
                      ? "bg-rose-500/15 border-rose-500/50 text-white"
                      : "bg-white/5 border-white/10 text-slate-400"
                  }`}
                >
                  <span className="material-symbols-outlined text-[22px] text-rose-400 block mb-1">videocam</span>
                  <p className="text-xs font-bold">Video Livestream</p>
                  <p className="text-[10px] text-slate-400 mt-0.5">Camera + gifts + chat</p>
                </button>
                <button
                  type="button"
                  onClick={() => setMode("audio")}
                  className={`p-3 rounded-2xl border text-left transition-all ${
                    mode === "audio"
                      ? "bg-violet-500/15 border-violet-500/50 text-white"
                      : "bg-white/5 border-white/10 text-slate-400"
                  }`}
                >
                  <span className="material-symbols-outlined text-[22px] text-violet-400 block mb-1">podcasts</span>
                  <p className="text-xs font-bold">Audio Space</p>
                  <p className="text-[10px] text-slate-400 mt-0.5">Speakers stage + co-hosts</p>
                </button>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-400 block mb-1.5">Broadcast title</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={90}
                  placeholder={mode === "audio" ? "e.g., Creator Q&A Roundtable" : "e.g., Live Behind-the-Scenes Studio"}
                  className="w-full rounded-xl bg-[#0a0f16] border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#3b82f6]"
                  autoFocus
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-400 block mb-1.5">Topic</label>
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                        category === cat
                          ? "bg-[#3b82f6] border-[#3b82f6] text-white"
                          : "bg-white/5 border-white/10 text-slate-300"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <PrimaryButton type="submit" disabled={isCreating || !title.trim()} className="w-full rounded-xl py-3">
                {isCreating ? "Starting room..." : mode === "audio" ? "Open Audio Space" : "Go Live Now"}
              </PrimaryButton>
            </motion.form>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
