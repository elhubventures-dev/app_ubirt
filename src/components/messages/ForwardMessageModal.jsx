import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { dataProvider } from "@/api/dataProvider";

export default function ForwardMessageModal({ message, onForward, onClose }) {
  const [query, setQuery] = useState("");
  const [sendingId, setSendingId] = useState(null);

  const { data: conversations = [], isLoading } = useQuery({
    queryKey: ["conversations", "forward-picker"],
    queryFn: () => dataProvider.getConversations({ includeArchived: false }),
  });

  const filtered = conversations.filter((c) =>
    `${c.name || ""} ${c.username || ""}`.toLowerCase().includes(query.trim().toLowerCase())
  );

  const handleSelect = async (chatId) => {
    setSendingId(chatId);
    try {
      await onForward(chatId, message);
      onClose();
    } finally {
      setSendingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[260] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 20 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[#101822] border border-white/10 rounded-3xl p-5 shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-white">Forward message</h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white">
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <div className="p-3 rounded-2xl bg-white/5 border border-white/10 text-xs text-slate-300 truncate">
          {message.text || (message.mediaType ? `Attachment (${message.mediaType})` : "Message")}
        </div>

        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search conversations..."
          className="w-full rounded-xl bg-[#0a0f16] border border-white/10 px-3 py-2 text-sm text-white focus:outline-none focus:border-[#3b82f6]"
        />

        <div className="max-h-64 overflow-y-auto space-y-1.5 hide-scrollbar">
          {isLoading ? (
            <p className="text-xs text-slate-400 text-center py-6">Loading chats...</p>
          ) : filtered.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">No matching chats.</p>
          ) : (
            filtered.map((chat) => (
              <button
                key={chat.id}
                type="button"
                disabled={sendingId === chat.id}
                onClick={() => handleSelect(chat.id)}
                className="w-full flex items-center justify-between gap-3 p-2.5 rounded-2xl bg-white/5 hover:bg-white/10 transition-colors text-left"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={chat.avatar || `https://api.dicebear.com/9.x/notionists/svg?seed=${chat.name || chat.id}`}
                    alt=""
                    className="w-9 h-9 rounded-full object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{chat.name}</p>
                    <p className="text-[11px] text-slate-400 capitalize">{chat.type || "direct"}</p>
                  </div>
                </div>
                <span className="px-3 py-1 rounded-full bg-[#3b82f6] text-white text-xs font-bold shrink-0">
                  {sendingId === chat.id ? "Sending..." : "Send"}
                </span>
              </button>
            ))
          )}
        </div>
      </motion.div>
    </div>
  );
}
