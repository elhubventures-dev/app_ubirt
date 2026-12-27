import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import PullToRefresh from "@/components/mobile/PullToRefresh";
import { dataProvider } from "@/api/dataProvider";
import { useNotifications } from "@/hooks/useNotifications";
import { getNotificationPath } from "@/lib/notificationLinks";
import { SkeletonRow } from "@/components/ui/SkeletonRow";
import { useToast } from "@/components/ui/use-toast";
import { motion, AnimatePresence } from "framer-motion";

const iconMap = {
  like: { icon: "favorite", color: "text-red-500", bg: "bg-red-500/10" },
  comment: { icon: "chat_bubble", color: "text-[#3b82f6]", bg: "bg-[#3b82f6]/10" },
  message: { icon: "mail", color: "text-sky-400", bg: "bg-sky-400/10" },
  follow: { icon: "person_add", color: "text-emerald-500", bg: "bg-emerald-500/10" },
  gift: { icon: "featured_seasonal_and_gifts", color: "text-amber-500", bg: "bg-amber-500/10" },
  system: { icon: "campaign", color: "text-purple-500", bg: "bg-purple-500/10" },
};

export default function Notifications() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: items = [], isLoading, markAllRead, markRead, isMarkingRead } = useNotifications();
  const { data: coAuthorInvites = [] } = useQuery({
    queryKey: ["coauthor-invites"],
    queryFn: () => dataProvider.getCoAuthorInvites?.() ?? [],
  });
  const pendingInvites = coAuthorInvites.filter((inv) => inv.status === "pending");
  const unreadCount = items.filter((item) => !item.read).length;

  const refreshNotifications = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["notifications"] }),
      queryClient.invalidateQueries({ queryKey: ["coauthor-invites"] }),
    ]);
  };

  const handleRespondInvite = async (inviteId, status) => {
    try {
      await dataProvider.respondCoAuthorInvite(inviteId, status);
      queryClient.invalidateQueries({ queryKey: ["coauthor-invites"] });
      toast({
        title: status === "accepted" ? "Collaboration accepted!" : "Invite declined",
        description: status === "accepted" ? "You are now credited as a co-author on this post." : "The invite was declined.",
      });
    } catch (err) {
      toast({ title: "Failed", description: err.message, variant: "destructive" });
    }
  };

  const onMarkAllRead = async () => {
    if (!unreadCount) return;
    await markAllRead();
  };

  const onItemClick = async (item) => {
    if (!item.read) await markRead(item.id);

    let path = getNotificationPath(item);
    if (!path && dataProvider.resolveNotificationLink) {
      path = await dataProvider.resolveNotificationLink(item);
    }
    if (path) navigate(path);
  };

  return (
    <PullToRefresh onRefresh={refreshNotifications} className="min-h-full">
    <div className="flex flex-col min-h-full pb-20 pt-4 px-2 sm:px-4 overflow-hidden relative">
      <div className="absolute inset-0 pointer-events-none bg-[#101822] z-0" />
      <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[40%] bg-[#3b82f6]/5 blur-[120px] rounded-full z-0 pointer-events-none" />

      <div className="relative z-10">
        <div className="flex items-center justify-between px-2 mb-6">
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Inbox
            {unreadCount > 0 && (
              <span className="ml-2 text-sm font-semibold text-[#3b82f6]">{unreadCount} new</span>
            )}
          </h1>
          <button
            type="button"
            disabled={!unreadCount || isMarkingRead}
            onClick={onMarkAllRead}
            className="text-slate-400 text-sm font-medium hover:text-white transition-colors disabled:opacity-40"
          >
            Mark all read
          </button>
        </div>

        {pendingInvites.length > 0 && (
          <div className="mb-6 space-y-2 px-1">
            <p className="text-xs font-bold uppercase tracking-wider text-violet-300 px-1">
              Co-Author Invites ({pendingInvites.length})
            </p>
            {pendingInvites.map((inv) => (
              <div
                key={inv.id}
                className="p-4 rounded-2xl bg-violet-500/10 border border-violet-500/30 flex flex-col gap-3"
              >
                <div>
                  <p className="text-sm font-semibold text-white">
                    @{inv.fromUsername} invited you to co-author &ldquo;{inv.postTitle}&rdquo;
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Accepting adds your credit badge to the post on the feed.
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleRespondInvite(inv.id, "accepted")}
                    className="flex-1 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-xs font-bold text-white"
                  >
                    Accept Invite
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRespondInvite(inv.id, "declined")}
                    className="flex-1 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-slate-300"
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {isLoading ? (
          <div className="space-y-4 px-2" aria-label="Loading notifications">
            <SkeletonRow height="lg" count={5} />
          </div>
        ) : !items.length ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-20 h-20 bg-white/5 rounded-full flex items-center justify-center mb-4">
               <span className="material-symbols-outlined text-[40px] text-slate-600">notifications_off</span>
            </div>
            <p className="text-slate-300 font-semibold">All caught up!</p>
            <p className="text-sm text-slate-500 mt-1">Check back later for new notifications.</p>
          </div>
        ) : (
          <div className="space-y-1.5">
            <AnimatePresence>
              {items.map((item, i) => {
                const config = iconMap[item.type.toLowerCase()] || iconMap.system;
                return (
                  <motion.button
                    type="button"
                    key={item.id}
                    onClick={() => onItemClick(item)}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.05 }}
                    className={`w-full text-left flex gap-4 p-4 rounded-2xl border transition-colors relative overflow-hidden group ${
                      item.read
                        ? "bg-white/[0.03] border-transparent hover:bg-white/5"
                        : "bg-white/5 border-white/5 hover:border-white/10 hover:bg-white/10"
                    }`}
                  >
                    {!item.read && (
                      <div className="absolute top-1/2 -translate-y-1/2 left-1.5 w-1.5 h-1.5 bg-[#3b82f6] rounded-full shadow-[0_0_6px_rgba(59,130,246,0.8)]" />
                    )}

                    <div className="relative shrink-0 ml-2">
                       {item.type === "system" ? (
                          <div className="w-12 h-12 rounded-full bg-slate-800 flex items-center justify-center">
                             <img src="/pwa-192x192.png" className="w-full h-full object-contain rounded-full" alt="UBIRT" />
                          </div>
                       ) : (
                          <div className="w-12 h-12 rounded-full bg-slate-800 overflow-hidden">
                            <img src={`https://api.dicebear.com/9.x/notionists/svg?seed=${item.id}`} className="w-full h-full object-cover" alt="" />
                          </div>
                       )}
                       <div className={`absolute -bottom-1 -right-1 w-6 h-6 rounded-full ${config.bg} flex items-center justify-center border-2 border-[#151c27]`}>
                         <span className={`material-symbols-outlined text-[12px] fill-1 ${config.color}`}>{config.icon}</span>
                       </div>
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col justify-center">
                       <p className={`text-[14px] leading-snug ${item.read ? "text-slate-400" : "text-slate-200"}`}>
                         {item.text}
                       </p>
                       <p className="text-xs text-slate-500 mt-1 font-medium">{item.time || "2 hours ago"}</p>
                    </div>
                  </motion.button>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
    </PullToRefresh>
  );
}
