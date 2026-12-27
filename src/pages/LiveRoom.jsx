import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { dataProvider } from "@/api/dataProvider";
import { useAuth } from "@/lib/AuthContext";
import { useToast } from "@/components/ui/use-toast";
import { useDailyCall } from "@/hooks/useDailyCall";
import { joinLiveRoomApi } from "@/lib/callsApi";
import GiftAnimation from "@/components/monetization/GiftAnimation";

const LIVE_GIFTS = [
  { id: "spark", name: "Spark", icon: "✨", coins: 10 },
  { id: "fire", name: "Fire", icon: "🔥", coins: 50 },
  { id: "rocket", name: "Rocket", icon: "🚀", coins: 100 },
  { id: "crown", name: "Crown", icon: "👑", coins: 250 },
];

export default function LiveRoom() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const daily = useDailyCall();

  const [chatText, setChatText] = useState("");
  const [sending, setSending] = useState(false);
  const [showGifts, setShowGifts] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [showCohosts, setShowCohosts] = useState(false);
  const [activeGiftAnim, setActiveGiftAnim] = useState(null);
  const [isMuted, setIsMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [localStream, setLocalStream] = useState(null);
  const videoRef = useRef(null);
  const chatScrollRef = useRef(null);

  const { data: room, isLoading, refetch } = useQuery({
    queryKey: ["live-room", id],
    queryFn: () => dataProvider.getLiveRoom(id),
    enabled: Boolean(id),
    refetchInterval: 4000,
  });

  const isHost = Boolean(
    room && (room.hostId === user?.id || room.hostId === "me" || room.hostUsername === user?.username)
  );
  const isAudio = room?.mode === "audio";
  const pendingRequests = useMemo(
    () => (room?.cohostRequests ?? []).filter((r) => r.status === "pending"),
    [room?.cohostRequests]
  );

  // Build live gift leaderboard from room messages
  const giftLeaderboard = useMemo(() => {
    const map = new Map();
    for (const msg of room?.messages ?? []) {
      if (!msg.giftCoins || msg.giftCoins <= 0) continue;
      const key = msg.username || msg.name || "fan";
      const prev = map.get(key) || { username: msg.username || key, name: msg.name || key, coins: 0 };
      prev.coins += Number(msg.giftCoins) || 0;
      map.set(key, prev);
    }
    return [...map.values()].sort((a, b) => b.coins - a.coins).slice(0, 10);
  }, [room?.messages]);

  // Auto-scroll live chat
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [room?.messages?.length]);

  // Local camera preview for video host (when Daily room isn't attached)
  useEffect(() => {
    if (!room || isAudio || !isHost || room.status !== "live") return undefined;
    let mounted = true;
    let stream = null;
    if (navigator?.mediaDevices?.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({ video: { facingMode: "user" }, audio: true })
        .then((s) => {
          if (!mounted) {
            s.getTracks().forEach((t) => t.stop());
            return;
          }
          stream = s;
          setLocalStream(s);
          if (videoRef.current) {
            videoRef.current.srcObject = s;
          }
        })
        .catch(() => {
          // Graceful fallback when camera permission isn't granted
        });
    }
    return () => {
      mounted = false;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [room?.id, isAudio, isHost, room?.status]);

  // Connect Daily.co when live room has a Daily room URL
  useEffect(() => {
    if (!room?.dailyRoomUrl || room.status !== "live") return undefined;
    let active = true;
    joinLiveRoomApi({ roomId: room.id, asCohost: isHost })
      .then((res) => {
        if (!active || !res?.roomUrl || res?.simulated) return;
        return daily.join({
          roomUrl: res.roomUrl,
          token: res.token,
          startVideo: !isAudio && isHost,
        });
      })
      .catch(() => {});
    return () => {
      active = false;
      daily.destroy().catch(() => {});
    };
  }, [room?.id, room?.dailyRoomUrl, room?.status]);

  const toggleMic = () => {
    const next = !isMuted;
    setIsMuted(next);
    localStream?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    if (daily.isJoined) daily.toggleMute();
  };

  const toggleCam = () => {
    const next = !camOff;
    setCamOff(next);
    localStream?.getVideoTracks().forEach((t) => {
      t.enabled = !next;
    });
    if (daily.isJoined) daily.toggleCamera();
  };

  const handleSendChat = async (e) => {
    e.preventDefault();
    const val = chatText.trim();
    if (!val || sending) return;
    setSending(true);
    try {
      await dataProvider.sendLiveMessage(id, { text: val });
      setChatText("");
      await refetch();
    } catch (err) {
      toast({ title: "Message failed", description: err.message, variant: "destructive" });
    } finally {
      setSending(false);
    }
  };

  const handleSendGift = async (gift) => {
    setShowGifts(false);
    try {
      await dataProvider.sendLiveMessage(id, {
        text: `Sent ${gift.name} ${gift.icon}`,
        giftCoins: gift.coins,
        giftName: gift.name,
      });
      setActiveGiftAnim({ ...gift, id: `${gift.id}-${Date.now()}` });
      setTimeout(() => setActiveGiftAnim(null), 1600);
      queryClient.invalidateQueries({ queryKey: ["wallet-balance"] });
      await refetch();
    } catch (err) {
      toast({ title: "Gift failed", description: err.message, variant: "destructive" });
    }
  };

  const handleRequestCohost = async () => {
    try {
      await dataProvider.requestLiveCohost(id);
      toast({ title: "Request sent", description: "The host will be notified that you want to join the stage." });
      await refetch();
    } catch (err) {
      toast({ title: "Could not request", description: err.message, variant: "destructive" });
    }
  };

  const handleRespondCohost = async (requestId, status) => {
    try {
      await dataProvider.respondLiveCohost(id, requestId, status);
      toast({ title: status === "accepted" ? "Co-host added to stage!" : "Request declined" });
      await refetch();
    } catch (err) {
      toast({ title: "Action failed", description: err.message, variant: "destructive" });
    }
  };

  const handleEndLive = async () => {
    try {
      localStream?.getTracks().forEach((t) => t.stop());
      await dataProvider.endLiveRoom(id);
      queryClient.invalidateQueries({ queryKey: ["live-rooms"] });
      toast({ title: "Broadcast ended" });
      navigate("/live");
    } catch (err) {
      toast({ title: "Could not end room", description: err.message, variant: "destructive" });
    }
  };

  if (isLoading) {
    return (
      <div className="h-[100dvh] bg-[#0a0f16] text-white flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-t-2 border-b-2 border-rose-500 animate-spin" />
      </div>
    );
  }

  if (!room) {
    return (
      <div className="h-[100dvh] bg-[#0a0f16] text-white flex flex-col items-center justify-center p-6 text-center">
        <span className="material-symbols-outlined text-[48px] text-slate-500 mb-3">sensors_off</span>
        <h1 className="text-lg font-bold">Broadcast not found</h1>
        <p className="text-xs text-slate-400 mt-1 mb-5">This room may have already ended.</p>
        <Link to="/live" className="px-5 py-2.5 rounded-full bg-[#3b82f6] text-sm font-bold text-white">
          Browse Live Rooms
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[100dvh] bg-[#070b11] text-white overflow-hidden relative">
      <GiftAnimation gift={activeGiftAnim} onDone={() => setActiveGiftAnim(null)} />

      {/* Top HUD */}
      <header className="shrink-0 px-3 py-3 bg-[#101822]/90 backdrop-blur-xl border-b border-white/10 flex items-center justify-between gap-2 z-20">
        <div className="flex items-center gap-2 min-w-0">
          <Link to="/live" className="p-1.5 rounded-full hover:bg-white/10 text-slate-300 shrink-0">
            <span className="material-symbols-outlined text-[20px]">arrow_back_ios</span>
          </Link>
          <img
            src={room.hostAvatar || `https://api.dicebear.com/9.x/notionists/svg?seed=${room.hostUsername}`}
            alt=""
            className="w-8 h-8 rounded-full object-cover border border-rose-400/50 shrink-0"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${room.status === "live" ? "bg-rose-500 text-white" : "bg-slate-700 text-slate-300"}`}>
                {room.status === "live" ? "LIVE" : "ENDED"}
              </span>
              <h1 className="text-xs font-bold truncate">{room.title}</h1>
            </div>
            <p className="text-[10px] text-slate-400 truncate">
              @{room.hostUsername} · {room.viewerCount ?? 1} watching · {room.totalGiftsCoins ?? 0} coins
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowLeaderboard((v) => !v)}
            className="px-2.5 py-1.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[11px] font-bold flex items-center gap-1"
            title="Gift Leaderboard"
          >
            <span className="material-symbols-outlined text-[15px]">trophy</span>
            <span className="hidden sm:inline">Top Gifts</span>
          </button>

          {isHost ? (
            <>
              <button
                type="button"
                onClick={() => setShowCohosts((v) => !v)}
                className="relative px-2.5 py-1.5 rounded-full bg-white/10 text-xs font-bold flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-[16px]">group_add</span>
                {pendingRequests.length > 0 && (
                  <span className="w-4 h-4 rounded-full bg-rose-500 text-[10px] flex items-center justify-center font-black">
                    {pendingRequests.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={handleEndLive}
                className="px-3 py-1.5 rounded-full bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white"
              >
                End
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleRequestCohost}
              className="px-3 py-1.5 rounded-full bg-violet-600/80 hover:bg-violet-500 text-[11px] font-bold text-white flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[14px]">front_hand</span>
              Co-Host
            </button>
          )}
        </div>
      </header>

      {/* Main Split Area: Stage + Live Chat */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* Stage */}
        <div className="relative h-[44%] lg:h-full lg:flex-1 bg-gradient-to-br from-[#111a29] via-[#0c121e] to-[#080c14] flex flex-col items-center justify-center p-4 border-b lg:border-b-0 lg:border-r border-white/10 overflow-hidden">
          {isAudio ? (
            <div className="w-full max-w-lg space-y-5">
              <div className="text-center">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-500/20 border border-violet-500/30 text-violet-300 text-[11px] font-bold uppercase tracking-wider">
                  <span className="material-symbols-outlined text-[15px]">graphic_eq</span>
                  Audio Space Stage
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {(room.speakers ?? []).map((sp) => (
                  <div
                    key={sp.id || sp.username}
                    className="flex flex-col items-center p-3 rounded-2xl bg-white/5 border border-white/10"
                  >
                    <div className={`relative w-16 h-16 rounded-full p-0.5 ${sp.role === "host" ? "bg-gradient-to-tr from-rose-500 to-violet-500" : "bg-gradient-to-tr from-blue-500 to-emerald-400"}`}>
                      <img
                        src={`https://api.dicebear.com/9.x/notionists/svg?seed=${sp.username}`}
                        alt=""
                        className="w-full h-full rounded-full object-cover bg-[#0a0f16]"
                      />
                      <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[#101822] border border-white/20 flex items-center justify-center">
                        <span className="material-symbols-outlined text-[13px] text-emerald-400">
                          {sp.muted ? "mic_off" : "mic"}
                        </span>
                      </span>
                    </div>
                    <p className="text-xs font-bold text-white mt-2 truncate max-w-full">{sp.name}</p>
                    <span className="text-[10px] uppercase tracking-wider text-violet-300 font-semibold">
                      {sp.role}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="relative w-full h-full max-w-3xl rounded-2xl overflow-hidden bg-black border border-white/10 flex items-center justify-center">
              {isHost && localStream && !camOff ? (
                <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
              ) : (
                <div className="flex flex-col items-center text-center px-6">
                  <div className="w-24 h-24 rounded-full p-1 bg-gradient-to-tr from-rose-500 via-violet-500 to-blue-500 mb-3 animate-pulse">
                    <img
                      src={room.hostAvatar || `https://api.dicebear.com/9.x/notionists/svg?seed=${room.hostUsername}`}
                      alt=""
                      className="w-full h-full rounded-full object-cover bg-[#0a0f16]"
                    />
                  </div>
                  <p className="text-sm font-bold text-white">{room.hostName} is broadcasting live</p>
                  <p className="text-xs text-slate-400 mt-1">
                    {daily.isJoined
                      ? "Connected via live media room"
                      : "Interactive live stream active · chat & send gifts below"}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Stage Controls for Host / Speaker */}
          {isHost && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-[#101822]/90 backdrop-blur-md border border-white/10 rounded-full px-3 py-1.5">
              <button
                type="button"
                onClick={toggleMic}
                className={`p-2 rounded-full ${isMuted ? "bg-rose-500 text-white" : "bg-white/10 text-white"}`}
                title={isMuted ? "Unmute" : "Mute"}
              >
                <span className="material-symbols-outlined text-[18px]">{isMuted ? "mic_off" : "mic"}</span>
              </button>
              {!isAudio && (
                <button
                  type="button"
                  onClick={toggleCam}
                  className={`p-2 rounded-full ${camOff ? "bg-rose-500 text-white" : "bg-white/10 text-white"}`}
                  title={camOff ? "Turn camera on" : "Turn camera off"}
                >
                  <span className="material-symbols-outlined text-[18px]">{camOff ? "videocam_off" : "videocam"}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Live Chat Column */}
        <div className="flex-1 lg:max-w-sm flex flex-col min-h-0 bg-[#0d1420]">
          <div className="px-4 py-2.5 border-b border-white/5 flex items-center justify-between text-xs font-bold text-slate-300">
            <span>Live Chat</span>
            <span className="text-[11px] font-normal text-slate-400">{room.messages?.length ?? 0} messages</span>
          </div>

          <div ref={chatScrollRef} className="flex-1 overflow-y-auto px-3 py-3 space-y-2 hide-scrollbar">
            {(room.messages ?? []).map((msg) => (
              <div
                key={msg.id}
                className={`rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                  msg.giftCoins > 0
                    ? "bg-amber-500/15 border border-amber-500/30 text-amber-100"
                    : "bg-white/5 text-slate-200"
                }`}
              >
                <span className="font-bold text-white mr-1.5">@{msg.username}</span>
                <span>{msg.text}</span>
                {msg.giftCoins > 0 && (
                  <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded-full bg-amber-500/25 text-amber-300 text-[10px] font-bold">
                    +{msg.giftCoins} coins
                  </span>
                )}
              </div>
            ))}
          </div>

          {/* Gift picker strip */}
          <AnimatePresence>
            {showGifts && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 12 }}
                className="px-3 py-2.5 border-t border-white/10 bg-[#141e2e] grid grid-cols-4 gap-2"
              >
                {LIVE_GIFTS.map((gift) => (
                  <button
                    key={gift.id}
                    type="button"
                    onClick={() => handleSendGift(gift)}
                    className="flex flex-col items-center p-2 rounded-2xl bg-white/5 hover:bg-amber-500/20 border border-white/10 transition-colors"
                  >
                    <span className="text-2xl">{gift.icon}</span>
                    <span className="text-[11px] font-bold text-white mt-0.5">{gift.name}</span>
                    <span className="text-[10px] text-amber-300 font-semibold">{gift.coins}c</span>
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Chat Composer */}
          <form
            onSubmit={handleSendChat}
            className="shrink-0 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] border-t border-white/10 bg-[#101822] flex items-center gap-2"
          >
            <button
              type="button"
              onClick={() => setShowGifts((v) => !v)}
              className={`p-2.5 rounded-full shrink-0 transition-colors ${
                showGifts ? "bg-amber-500 text-black" : "bg-amber-500/15 text-amber-300 hover:bg-amber-500/25"
              }`}
              title="Send a live gift"
            >
              <span className="material-symbols-outlined text-[20px]">featured_seasonal_and_gifts</span>
            </button>
            <input
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder="Say something live..."
              className="flex-1 bg-[#1a2332] border border-white/10 rounded-full px-4 py-2 text-sm text-white focus:outline-none focus:border-[#3b82f6]"
            />
            <button
              type="submit"
              disabled={sending || !chatText.trim()}
              className="p-2.5 rounded-full bg-[#3b82f6] text-white disabled:opacity-40 shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]">send</span>
            </button>
          </form>
        </div>
      </div>

      {/* Live Gift Leaderboard Drawer */}
      <AnimatePresence>
        {showLeaderboard && (
          <div className="fixed inset-0 z-[220] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-4" onClick={() => setShowLeaderboard(false)}>
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm bg-[#101822] border border-white/10 rounded-3xl p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-amber-400">trophy</span>
                  Live Gift Leaderboard
                </h3>
                <button type="button" onClick={() => setShowLeaderboard(false)} className="text-slate-400">
                  <span className="material-symbols-outlined text-[20px]">close</span>
                </button>
              </div>
              {giftLeaderboard.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">No gifts sent yet. Be the first supporter!</p>
              ) : (
                <div className="space-y-2">
                  {giftLeaderboard.map((entry, idx) => (
                    <div key={entry.username} className="flex items-center justify-between p-2.5 rounded-2xl bg-white/5 border border-white/5">
                      <div className="flex items-center gap-2.5">
                        <span className={`w-6 h-6 rounded-full text-xs font-black flex items-center justify-center ${idx === 0 ? "bg-amber-400 text-black" : "bg-white/10 text-white"}`}>
                          {idx + 1}
                        </span>
                        <div>
                          <p className="text-xs font-bold text-white">{entry.name}</p>
                          <p className="text-[10px] text-slate-400">@{entry.username}</p>
                        </div>
                      </div>
                      <span className="text-xs font-bold text-amber-300">{entry.coins} coins</span>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Host Co-Host Requests Drawer */}
      <AnimatePresence>
        {showCohosts && isHost && (
          <div className="fixed inset-0 z-[220] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-4" onClick={() => setShowCohosts(false)}>
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm bg-[#101822] border border-white/10 rounded-3xl p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold">Co-Host & Speaker Requests</h3>
                <button type="button" onClick={() => setShowCohosts(false)} className="text-slate-400">
                  <span className="material-symbols-outlined text-[20px]">close</span>
                </button>
              </div>
              {pendingRequests.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">No pending stage requests.</p>
              ) : (
                <div className="space-y-2">
                  {pendingRequests.map((req) => (
                    <div key={req.id} className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-white/5 border border-white/10">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{req.name}</p>
                        <p className="text-[10px] text-slate-400 truncate">@{req.username}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleRespondCohost(req.id, "accepted")}
                          className="px-3 py-1 rounded-full bg-emerald-500 text-black text-xs font-bold"
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRespondCohost(req.id, "declined")}
                          className="px-2.5 py-1 rounded-full bg-white/10 text-slate-300 text-xs font-semibold"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
