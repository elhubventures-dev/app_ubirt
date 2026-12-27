import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { dataProvider } from "@/api/dataProvider";
import { mapBadgesWithUnlock } from "@/lib/achievementBadges";
import { useToast } from "@/components/ui/use-toast";

export default function Achievements() {
  const [activeTab, setActiveTab] = useState("badges");
  const [leaderboardType, setLeaderboardType] = useState("creators");
  const [checkingIn, setCheckingIn] = useState(false);
  const [claimingQuestId, setClaimingQuestId] = useState(null);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["achievements"],
    queryFn: () => dataProvider.getAchievements(),
  });

  const { data: streak, refetch: refetchStreak } = useQuery({
    queryKey: ["daily-streak"],
    queryFn: () => dataProvider.getDailyStreak(),
  });

  const { data: leaderboards, isLoading: loadingLeaderboards } = useQuery({
    queryKey: ["weekly-leaderboards"],
    queryFn: () => dataProvider.getWeeklyLeaderboards(),
    enabled: activeTab === "leaderboards",
  });

  const level = data?.level || 1;
  const xp = data?.xp || 0;
  const xpNeeded = data?.xpForNextLevel ?? level * level * 100;
  const progress = data?.xpProgress ?? 0;
  const quests = data?.quests ?? [];
  const displayBadges = mapBadgesWithUnlock(data?.badges);

  const handleCheckIn = async () => {
    setCheckingIn(true);
    try {
      const res = await dataProvider.checkInDailyStreak();
      await refetchStreak();
      queryClient.invalidateQueries({ queryKey: ["wallet-balance"] });
      toast({
        title: res.alreadyCheckedIn ? "Already checked in today!" : `Day ${res.count} streak!`,
        description: res.coinsAwarded
          ? `+${res.coinsAwarded} platform coins added to your wallet.`
          : "Come back tomorrow to keep your streak alive.",
      });
    } catch (err) {
      toast({ title: "Check-in failed", description: err.message, variant: "destructive" });
    } finally {
      setCheckingIn(false);
    }
  };

  const handleClaimQuest = async (quest) => {
    const coinReward = quest.coinReward ?? 20;
    setClaimingQuestId(quest.id);
    try {
      const res = await dataProvider.claimQuestReward(quest.id, coinReward);
      await refetch();
      queryClient.invalidateQueries({ queryKey: ["wallet-balance"] });
      toast({
        title: "Quest coins claimed!",
        description: `+${res.coinsAwarded ?? coinReward} coins added to your wallet.`,
      });
    } catch (err) {
      toast({ title: "Could not claim reward", description: err.message, variant: "destructive" });
    } finally {
      setClaimingQuestId(null);
    }
  };

  const boardList =
    leaderboardType === "creators"
      ? leaderboards?.topCreators ?? []
      : leaderboards?.topSupporters ?? [];

  return (
    <div className="flex flex-col h-[100dvh] bg-[#0a0f16] text-white overflow-hidden relative">
      <div className="absolute top-[-10%] right-[-10%] w-[50%] h-[40%] bg-purple-600/10 blur-[120px] rounded-full pointer-events-none z-0" />
      <div className="absolute bottom-[-10%] left-[-10%] w-[60%] h-[50%] bg-blue-600/10 blur-[120px] rounded-full pointer-events-none z-0" />

      <header className="shrink-0 px-4 py-4 bg-[#101822]/80 backdrop-blur-xl border-b border-white/5 flex items-center justify-between z-10 shadow-sm relative">
        <Link to="/profile" className="text-[#3b82f6] flex items-center gap-1 hover:bg-white/5 rounded-full p-1.5 -ml-1.5 transition-colors">
          <span className="material-symbols-outlined text-[24px]">arrow_back_ios</span>
        </Link>
        <h1 className="text-base font-bold tracking-wide absolute left-1/2 -translate-x-1/2">Rewards &amp; Ranks</h1>
        <Link to="/wallet" className="text-xs font-bold text-amber-300 hover:underline">
          Wallet
        </Link>
      </header>

      <div className="flex-1 overflow-y-auto hide-scrollbar relative z-10">
        <div className="px-4 py-6 max-w-lg mx-auto space-y-6">
          {/* Daily Streak Banner */}
          <section className="bg-gradient-to-r from-amber-500/20 via-orange-500/15 to-rose-500/20 border border-amber-500/30 p-4 rounded-3xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/25 border border-amber-400/40 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-amber-300 text-[28px]">local_fire_department</span>
              </div>
              <div className="min-w-0">
                <p className="text-base font-black text-white">
                  {streak?.count ?? 0}-Day Streak
                </p>
                <p className="text-xs text-amber-200/90">
                  {streak?.checkedInToday
                    ? "Today's streak coins claimed!"
                    : `Check in now for +${streak?.nextRewardCoins ?? 10} coins`}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={checkingIn || streak?.checkedInToday}
              onClick={handleCheckIn}
              className={`px-4 py-2 rounded-full text-xs font-black shrink-0 transition-transform ${
                streak?.checkedInToday
                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                  : "bg-amber-400 text-black hover:scale-105 shadow-[0_0_15px_rgba(251,191,36,0.4)]"
              }`}
            >
              {streak?.checkedInToday ? "Checked In ✓" : checkingIn ? "..." : `Claim +${streak?.nextRewardCoins ?? 10}c`}
            </button>
          </section>

          {/* Creator Level Ring */}
          <section className="bg-white/5 border border-white/10 p-6 rounded-3xl backdrop-blur-sm text-center relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-yellow-500/10 blur-3xl rounded-full pointer-events-none" />
            <h2 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4">Creator Level</h2>

            <div className="relative w-32 h-32 mx-auto flex items-center justify-center">
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="45" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="6" />
                <motion.circle
                  cx="50"
                  cy="50"
                  r="45"
                  fill="none"
                  stroke="url(#gradient)"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray="283"
                  initial={{ strokeDashoffset: 283 }}
                  animate={{ strokeDashoffset: 283 - (283 * progress) / 100 }}
                  transition={{ duration: 1.5, ease: "easeOut" }}
                />
                <defs>
                  <linearGradient id="gradient" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#8b5cf6" />
                    <stop offset="100%" stopColor="#3b82f6" />
                  </linearGradient>
                </defs>
              </svg>
              <div className="absolute flex flex-col items-center">
                <span className="text-4xl font-black bg-clip-text text-transparent bg-gradient-to-br from-purple-400 to-blue-400 drop-shadow-sm">
                  {level}
                </span>
              </div>
            </div>

            <div className="mt-5">
              <p className="text-sm font-semibold text-white">
                {xp} / {xpNeeded} XP
              </p>
              <p className="text-xs text-slate-400 mt-1">Keep creating to reach Level {level + 1}!</p>
            </div>
          </section>

          {/* 3-Tab Switcher */}
          <div className="flex bg-white/5 p-1 rounded-2xl border border-white/5">
            {[
              { id: "badges", label: "Badges" },
              { id: "quests", label: "Daily Quests" },
              { id: "leaderboards", label: "Leaderboards" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`flex-1 py-2 text-xs sm:text-sm font-bold rounded-xl transition-all ${
                  activeTab === t.id ? "bg-white/10 text-white shadow-sm" : "text-slate-400 hover:text-white"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {activeTab === "badges" && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="grid grid-cols-2 gap-4">
              {isLoading ? (
                <p className="text-center text-slate-400 mt-10 col-span-2">Loading...</p>
              ) : (
                displayBadges.map((badge, i) => (
                  <motion.div
                    key={badge.id}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: i * 0.08 }}
                    whileHover={badge.unlocked ? { scale: 1.05, y: -5 } : {}}
                    className={`relative p-5 rounded-3xl border flex flex-col items-center text-center overflow-hidden group ${
                      badge.unlocked
                        ? "bg-white/5 border-white/10 cursor-pointer"
                        : "bg-white/5 border-white/5 opacity-60 grayscale"
                    }`}
                  >
                    {badge.unlocked && (
                      <div className="absolute inset-0 bg-gradient-to-br from-white/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                    )}
                    <div
                      className={`w-16 h-16 rounded-2xl mb-3 flex items-center justify-center bg-gradient-to-br ${badge.color} shadow-lg relative`}
                    >
                      <div
                        className="absolute inset-0 bg-white/20 rounded-2xl"
                        style={{ clipPath: "polygon(0 0, 100% 0, 100% 30%, 0 70%)" }}
                      />
                      <span className="material-symbols-outlined text-white text-[32px] drop-shadow-md">{badge.icon}</span>
                    </div>
                    <h3 className="font-bold text-sm text-white mb-1">{badge.title}</h3>
                    <p className="text-[10px] text-slate-400 leading-tight">{badge.description}</p>
                  </motion.div>
                ))
              )}
            </motion.div>
          )}

          {activeTab === "quests" && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
              {quests.map((quest, i) => {
                const coinReward = quest.coinReward ?? 20;
                const isClaimed = Boolean(quest.claimed);
                return (
                  <motion.div
                    key={quest.id}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.08 }}
                    className="bg-white/5 border border-white/10 p-5 rounded-3xl relative overflow-hidden"
                  >
                    {quest.completed && (
                      <div className="absolute top-0 right-0 w-16 h-16 bg-emerald-500/20 blur-xl rounded-full" />
                    )}
                    <div className="flex justify-between items-start gap-3 mb-3">
                      <div>
                        <h3 className={`font-bold text-sm ${quest.completed ? "text-emerald-400" : "text-white"}`}>
                          {quest.title}
                        </h3>
                        <div className="flex items-center gap-3 mt-1">
                          <p className="text-xs text-slate-400 flex items-center gap-1">
                            <span className="material-symbols-outlined text-[14px] text-yellow-500">stars</span>
                            +{quest.reward} XP
                          </p>
                          <p className="text-xs text-amber-300 font-semibold flex items-center gap-1">
                            <span className="material-symbols-outlined text-[14px]">monetization_on</span>
                            +{coinReward} coins
                          </p>
                        </div>
                      </div>
                      {quest.completed ? (
                        isClaimed ? (
                          <span className="px-3 py-1.5 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold shrink-0">
                            Claimed ✓
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={claimingQuestId === quest.id}
                            onClick={() => handleClaimQuest(quest)}
                            className="px-3.5 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 text-black text-xs font-black shrink-0 shadow"
                          >
                            {claimingQuestId === quest.id ? "..." : `Claim +${coinReward}c`}
                          </button>
                        )
                      ) : (
                        <div className="text-xs font-bold text-slate-400 shrink-0">
                          {quest.progress} / {quest.total}
                        </div>
                      )}
                    </div>
                    <div className="h-2 w-full bg-black/50 rounded-full overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.min(100, (quest.progress / quest.total) * 100)}%` }}
                        transition={{ duration: 1, delay: 0.3 + i * 0.08 }}
                        className={`h-full rounded-full ${quest.completed ? "bg-emerald-500" : "bg-[#3b82f6]"}`}
                      />
                    </div>
                  </motion.div>
                );
              })}
            </motion.div>
          )}

          {activeTab === "leaderboards" && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setLeaderboardType("creators")}
                  className={`py-2.5 rounded-2xl text-xs font-bold border transition-colors ${
                    leaderboardType === "creators"
                      ? "bg-[#3b82f6]/20 border-[#3b82f6]/50 text-white"
                      : "bg-white/5 border-white/10 text-slate-400"
                  }`}
                >
                  Weekly Top Creators
                </button>
                <button
                  type="button"
                  onClick={() => setLeaderboardType("supporters")}
                  className={`py-2.5 rounded-2xl text-xs font-bold border transition-colors ${
                    leaderboardType === "supporters"
                      ? "bg-amber-500/20 border-amber-500/50 text-amber-200"
                      : "bg-white/5 border-white/10 text-slate-400"
                  }`}
                >
                  Weekly Top Supporters
                </button>
              </div>

              {loadingLeaderboards ? (
                <p className="text-center text-slate-400 py-8 text-sm">Loading leaderboards...</p>
              ) : (
                <div className="space-y-2.5">
                  {boardList.map((row) => (
                    <Link
                      key={row.id || row.username}
                      to={`/user/${row.username}`}
                      className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/5 border border-white/10 hover:bg-white/10 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-full text-xs font-black flex items-center justify-center shrink-0 ${
                            row.rank === 1
                              ? "bg-amber-400 text-black"
                              : row.rank === 2
                                ? "bg-slate-300 text-black"
                                : row.rank === 3
                                  ? "bg-amber-700 text-white"
                                  : "bg-white/10 text-slate-300"
                          }`}
                        >
                          {row.rank}
                        </span>
                        <img
                          src={row.avatar || `https://api.dicebear.com/9.x/notionists/svg?seed=${row.username}`}
                          alt=""
                          className="w-10 h-10 rounded-full object-cover border border-white/10 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white truncate flex items-center gap-1">
                            {row.name}
                            {row.verified && (
                              <span className="material-symbols-outlined text-[#3b82f6] text-[15px]">verified</span>
                            )}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate">@{row.username}</p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-black text-white">{Number(row.score || 0).toLocaleString()}</p>
                        <p className="text-[10px] text-slate-400">{row.metric}</p>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </motion.div>
          )}

          <div className="h-10" />
        </div>
      </div>
    </div>
  );
}
