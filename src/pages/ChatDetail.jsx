import { useState, useRef, useEffect, useMemo } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useChatMessages, useConversation } from "@/hooks/useMessages";
import { useVoiceRecorder } from "@/hooks/useVoiceRecorder";
import ChatMessageList from "@/components/messages/ChatMessageList";
import ChatOptionsSheet from "@/components/messages/ChatOptionsSheet";
import ForwardMessageModal from "@/components/messages/ForwardMessageModal";
import { formatPresenceStatus } from "@/lib/presence";
import { getChatTheme } from "@/lib/chatThemes";
import { ALLOWED_CHAT_ACCEPT, validateChatAttachment } from "@/lib/uploadPolicy";
import { useToast } from "@/components/ui/use-toast";
import { dataProvider } from "@/api/dataProvider";
import { useCall } from "@/context/CallContext";

const QUICK_EMOJIS = ["😀", "😂", "❤️", "🔥", "👍", "🎉", "😮", "🙏", "💯", "✨"];

export default function ChatDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const draftKey = `ubirt.draft.${id}`;
  const [text, setText] = useState(() => localStorage.getItem(draftKey) || "");
  const [showEmoji, setShowEmoji] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [highlightedMessageId, setHighlightedMessageId] = useState(null);
  const [replyTo, setReplyTo] = useState(null);
  const [editingMessage, setEditingMessage] = useState(null);
  const [forwardingMessage, setForwardingMessage] = useState(null);
  const [pendingAttachment, setPendingAttachment] = useState(null);
  const [lockPpv, setLockPpv] = useState(false);
  const [ppvPriceCoins, setPpvPriceCoins] = useState("50");
  const [menuMessageId, setMenuMessageId] = useState(null);

  const { data: conversation, refetch: refetchConversation } = useConversation(id);
  const {
    data: messages = [],
    isLoading,
    sendMessage,
    isSending,
    editMessage,
    isEditing,
    forwardMessage,
    unlockPpvMessage,
    deleteMessage,
    isDeleting,
    toggleReaction,
    searchMessages,
    isTyping,
    peerPresent,
    updateTyping,
  } = useChatMessages(id);
  const { toast } = useToast();
  const { placeCall, isBusy: isCallBusy } = useCall();
  const theme = getChatTheme(conversation?.chatTheme);
  const presence = useMemo(
    () => formatPresenceStatus(conversation?.lastSeenAt, peerPresent),
    [conversation?.lastSeenAt, peerPresent]
  );
  const avatarSrc = conversation?.avatar || `https://api.dicebear.com/9.x/notionists/svg?seed=${conversation?.name || id}`;
  const profileLink = conversation?.username ? `/user/${conversation.username}` : null;
  const scrollRef = useRef(null);
  const fileInputRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const voiceStartRef = useRef(false);
  const voice = useVoiceRecorder();

  const chatMutation = useMutation({
    mutationFn: async ({ type, ...payload }) => {
      if (type === "mute") return dataProvider.setConversationMuted(id, payload.hours);
      if (type === "archive") return dataProvider.setConversationArchived(id, payload.archived);
      if (type === "theme") return dataProvider.updateChatTheme(id, payload.theme);
      return null;
    },
    onSuccess: () => {
      refetchConversation();
      queryClient.invalidateQueries({ queryKey: ["conversations"] });
    },
  });

  useEffect(() => {
    if (conversation?.type === "group") {
      navigate(`/group/${id}`, { replace: true });
    }
  }, [conversation, id, navigate]);

  useEffect(() => {
    if (scrollRef.current && !highlightedMessageId) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isTyping, highlightedMessageId]);

  useEffect(() => {
    if (!showSearch || searchQuery.trim().length < 2) {
      setSearchResults([]);
      return undefined;
    }
    const timer = setTimeout(async () => {
      try {
        const results = await searchMessages(searchQuery.trim());
        setSearchResults(results);
      } catch {
        setSearchResults([]);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery, showSearch, searchMessages]);

  const jumpToMessage = (messageId) => {
    setShowSearch(false);
    setSearchQuery("");
    setHighlightedMessageId(messageId);
    requestAnimationFrame(() => {
      const el = scrollRef.current?.querySelector(`[data-message-id="${messageId}"]`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });
    setTimeout(() => setHighlightedMessageId(null), 2600);
  };

  const handleTyping = (val) => {
    setText(val);
    if (!editingMessage) localStorage.setItem(draftKey, val);
    if (updateTyping) {
      updateTyping(true);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => updateTyping(false), 1500);
    }
  };

  const handleDeleteMessage = async (messageId, scope) => {
    setMenuMessageId(null);
    try {
      await deleteMessage({ messageId, scope });
    } catch (err) {
      toast({ title: "Failed to delete", description: err.message, variant: "destructive" });
    }
  };

  const handleFilePick = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const type = validateChatAttachment(file);
      const previewUrl = type === "image" || type === "video" ? URL.createObjectURL(file) : null;
      setPendingAttachment({ file, type, previewUrl, name: file.name, size: file.size });
    } catch (err) {
      toast({ title: "Invalid attachment", description: err.message, variant: "destructive" });
    }
  };

  const clearPendingAttachment = () => {
    if (pendingAttachment?.previewUrl) URL.revokeObjectURL(pendingAttachment.previewUrl);
    setPendingAttachment(null);
    setLockPpv(false);
  };

  const handleStartEdit = (msg) => {
    setReplyTo(null);
    setEditingMessage(msg);
    setText(msg.text || "");
  };

  const handleUnlockPpv = async (msg) => {
    try {
      await unlockPpvMessage({ messageId: msg.id, priceCoins: msg.ppvPriceCoins });
      toast({ title: "Media unlocked!", description: `Unlocked for ${msg.ppvPriceCoins} coins.` });
    } catch (err) {
      toast({ title: "Could not unlock", description: err.message, variant: "destructive" });
    }
  };

  const handleForward = async (targetChatId, sourceMessage) => {
    try {
      await forwardMessage({ targetChatId, sourceMessage });
      toast({ title: "Message forwarded" });
    } catch (err) {
      toast({ title: "Forward failed", description: err.message, variant: "destructive" });
    }
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const val = text.trim();

    if (editingMessage) {
      if (!val) return;
      try {
        await editMessage({ messageId: editingMessage.id, text: val });
        setEditingMessage(null);
        setText("");
        toast({ title: "Message updated" });
      } catch (err) {
        toast({ title: "Edit failed", description: err.message, variant: "destructive" });
      }
      return;
    }

    if (!val && !pendingAttachment) return;
    const lockedCoins =
      pendingAttachment && lockPpv ? Math.max(10, parseInt(ppvPriceCoins, 10) || 50) : 0;

    try {
      const attachmentPayload = pendingAttachment
        ? {
            type: pendingAttachment.type,
            file: pendingAttachment.file,
            fileName: pendingAttachment.name,
            fileSize: pendingAttachment.size,
          }
        : null;
      setText("");
      localStorage.removeItem(draftKey);
      setShowEmoji(false);
      clearPendingAttachment();
      await sendMessage({
        text: val,
        attachment: attachmentPayload,
        replyToId: replyTo?.id ?? null,
        ppvPriceCoins: lockedCoins,
      });
      setReplyTo(null);
    } catch (err) {
      toast({ title: "Failed to send", description: err.message, variant: "destructive" });
      setText(val);
    }
  };

  const appendEmoji = (emoji) => handleTyping(text + emoji);

  const handleStartVoice = async () => {
    if (voiceStartRef.current || voice.isRecording) return;
    voiceStartRef.current = true;
    try {
      setShowEmoji(false);
      await voice.startRecording();
    } catch (err) {
      const message =
        err?.name === "NotAllowedError"
          ? "Microphone access was denied. Allow microphone permission in your device settings."
          : err.message || "Allow microphone access to send voice messages.";
      toast({ title: "Microphone unavailable", description: message, variant: "destructive" });
    } finally {
      voiceStartRef.current = false;
    }
  };

  const handleSendVoice = async () => {
    if (!voice.blob || voice.blob.size < 500) {
      toast({ title: "Recording too short", description: "Hold the mic a little longer, then send again.", variant: "destructive" });
      voice.reset();
      return;
    }
    try {
      await sendMessage({
        text: "",
        attachment: { type: "audio", file: voice.blob, durationMs: voice.durationMs },
        replyToId: replyTo?.id ?? null,
      });
      setReplyTo(null);
      voice.reset();
    } catch (err) {
      toast({ title: "Failed to send voice", description: err.message, variant: "destructive" });
    }
  };

  const handleArchive = async (archived) => {
    try {
      await chatMutation.mutateAsync({ type: "archive", archived });
      toast({ title: archived ? "Chat archived" : "Moved to inbox" });
      if (archived) navigate("/messages");
    } catch (err) {
      toast({ title: "Could not update chat", description: err.message, variant: "destructive" });
    }
  };

  const handleStartCall = async (callType) => {
    try {
      await placeCall(id, callType);
    } catch (err) {
      toast({ title: "Call failed", description: err.message, variant: "destructive" });
    }
  };

  const isDirectChat = conversation?.type === "direct";

  return (
    <div className={`flex flex-col h-[100dvh] ${theme.page} text-white overflow-hidden relative`}>
      <header className={`shrink-0 grid grid-cols-[auto_1fr_auto] items-center gap-2 px-2 pt-[calc(env(safe-area-inset-top)+0.25rem)] pb-2 ${theme.header} backdrop-blur-xl border-b border-white/5 z-10 shadow-sm`}>
        <Link to="/messages" className="text-[#3b82f6] p-1.5 hover:bg-white/5 rounded-full transition-colors">
          <span className="material-symbols-outlined text-[22px]">arrow_back_ios</span>
        </Link>

        {profileLink ? (
          <Link to={profileLink} className="flex items-center justify-center gap-2 min-w-0 hover:opacity-90 transition-opacity">
            <div className="w-9 h-9 rounded-full bg-slate-800 overflow-hidden shadow-sm shrink-0">
              <img src={avatarSrc} alt={conversation?.name || "User"} className="w-full h-full object-cover" />
            </div>
            <div className="min-w-0 text-left">
              <h1 className="text-sm font-semibold truncate leading-tight">{conversation?.name || "Chat"}</h1>
              <span className={`text-[10px] font-medium ${presence.isActive ? "text-emerald-400" : "text-slate-500"}`}>{presence.label}</span>
            </div>
          </Link>
        ) : (
          <div className="flex items-center justify-center gap-2 min-w-0">
            <div className="w-9 h-9 rounded-full bg-slate-800 overflow-hidden shadow-sm shrink-0">
              <img src={avatarSrc} alt={conversation?.name || "User"} className="w-full h-full object-cover" />
            </div>
            <div className="min-w-0 text-left">
              <h1 className="text-sm font-semibold truncate leading-tight">{conversation?.name || "Chat"}</h1>
              <span className={`text-[10px] font-medium ${presence.isActive ? "text-emerald-400" : "text-slate-500"}`}>{presence.label}</span>
            </div>
          </div>
        )}

        <div className="flex items-center gap-0.5">
          {isDirectChat ? (
            <>
              <button
                type="button"
                disabled={isCallBusy}
                onClick={() => handleStartCall("audio")}
                className="min-w-9 min-h-9 flex items-center justify-center text-slate-300 hover:bg-white/5 rounded-full transition-colors disabled:opacity-40"
                aria-label="Audio call"
              >
                <span className="material-symbols-outlined text-[22px]">call</span>
              </button>
              <button
                type="button"
                disabled={isCallBusy}
                onClick={() => handleStartCall("video")}
                className="min-w-9 min-h-9 flex items-center justify-center text-slate-300 hover:bg-white/5 rounded-full transition-colors disabled:opacity-40"
                aria-label="Video call"
              >
                <span className="material-symbols-outlined text-[22px]">videocam</span>
              </button>
            </>
          ) : null}
          <button
            type="button"
            onClick={() => setShowOptions(true)}
            className="min-w-9 min-h-9 flex items-center justify-center text-slate-400 hover:bg-white/5 rounded-full transition-colors"
          >
            <span className="material-symbols-outlined text-[22px]">more_horiz</span>
          </button>
        </div>
      </header>

      {showSearch && (
        <div className="shrink-0 px-4 py-2 border-b border-white/5 bg-[#101822]/90 z-10">
          <div className="flex items-center gap-2">
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search messages..."
              className="flex-1 bg-[#1a2332] border border-white/10 rounded-xl px-3 py-2 text-sm text-white focus:outline-none"
              autoFocus
            />
            <button type="button" onClick={() => { setShowSearch(false); setSearchQuery(""); }} className="text-slate-400 text-sm px-2">
              Close
            </button>
          </div>
          {searchResults.length > 0 && (
            <div className="mt-2 max-h-36 overflow-y-auto space-y-1">
              {searchResults.map((msg) => (
                <button
                  key={msg.id}
                  type="button"
                  onClick={() => jumpToMessage(msg.id)}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white/10 text-xs text-slate-200 flex items-center justify-between gap-2"
                >
                  <span className="truncate">{msg.text}</span>
                  <span className="text-[10px] text-[#3b82f6] shrink-0">Jump</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <ChatMessageList
        messages={messages}
        isLoading={isLoading}
        scrollRef={scrollRef}
        conversation={conversation}
        theme={theme}
        menuMessageId={menuMessageId}
        setMenuMessageId={setMenuMessageId}
        highlightedMessageId={highlightedMessageId}
        onReply={(msg) => { setEditingMessage(null); setReplyTo(msg); }}
        onEdit={handleStartEdit}
        onForward={setForwardingMessage}
        onUnlockPpv={handleUnlockPpv}
        onDelete={handleDeleteMessage}
        onToggleReaction={(messageId, emoji) => toggleReaction({ messageId, emoji })}
        isDeleting={isDeleting}
        isTyping={isTyping}
      />

      <footer className={`shrink-0 px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-2 ${theme.footer} border-t border-white/5 z-10`}>
        {editingMessage && (
          <div className="mb-2 flex items-center justify-between gap-2 bg-amber-500/15 border border-amber-500/30 rounded-xl px-3 py-2">
            <div className="min-w-0">
              <p className="text-[10px] text-amber-300 font-bold uppercase">Editing message</p>
              <p className="text-xs text-slate-200 truncate">{editingMessage.text}</p>
            </div>
            <button type="button" onClick={() => { setEditingMessage(null); setText(""); }} className="text-slate-300 shrink-0">
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>
        )}

        {replyTo && !editingMessage && (
          <div className="mb-2 flex items-center justify-between gap-2 bg-[#1a2332] border border-white/10 rounded-xl px-3 py-2">
            <div className="min-w-0">
              <p className="text-[10px] text-[#3b82f6] font-semibold">Replying to {replyTo.senderName ?? "message"}</p>
              <p className="text-xs text-slate-300 truncate">{replyTo.mediaType === "audio" ? "Voice message" : replyTo.text || replyTo.mediaType}</p>
            </div>
            <button type="button" onClick={() => setReplyTo(null)} className="text-slate-400 shrink-0">
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>
        )}

        {pendingAttachment && (
          <div className="mb-2 bg-[#1a2332] border border-white/10 rounded-2xl p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {pendingAttachment.type === "image" && pendingAttachment.previewUrl ? (
                  <img src={pendingAttachment.previewUrl} alt="" className="w-10 h-10 rounded-lg object-cover shrink-0" />
                ) : (
                  <div className="w-10 h-10 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px] text-[#3b82f6]">
                      {pendingAttachment.type === "video" ? "movie" : "description"}
                    </span>
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">{pendingAttachment.name}</p>
                  <p className="text-[10px] text-slate-400 capitalize">{pendingAttachment.type}</p>
                </div>
              </div>
              <button type="button" onClick={clearPendingAttachment} className="text-slate-400 hover:text-white shrink-0">
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            {/* Optional PPV lock for DM media */}
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
              <label className="flex items-center gap-2 text-xs text-amber-300 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={lockPpv}
                  onChange={(e) => setLockPpv(e.target.checked)}
                  className="rounded accent-amber-400"
                />
                Lock media (PPV)
              </label>
              {lockPpv && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min="10"
                    max="10000"
                    value={ppvPriceCoins}
                    onChange={(e) => setPpvPriceCoins(e.target.value)}
                    className="w-20 rounded-lg bg-[#0d1420] border border-amber-500/40 px-2 py-1 text-xs text-white text-right"
                  />
                  <span className="text-[11px] text-amber-300 font-semibold">coins</span>
                </div>
              )}
            </div>
          </div>
        )}

        {(voice.isRecording || voice.hasPreview) && (
          <div className="mb-2 flex items-center justify-between gap-3 bg-[#1a2332] border border-white/10 rounded-2xl px-4 py-3">
            <div className="flex items-center gap-3 min-w-0">
              {voice.isRecording && <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse shrink-0" />}
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">{voice.isRecording ? "Recording..." : "Voice message ready"}</p>
                <p className="text-xs text-slate-400">{voice.durationLabel}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button type="button" onClick={voice.cancelRecording} className="px-3 py-1.5 rounded-full text-xs font-semibold text-slate-300 hover:bg-white/10">Cancel</button>
              {voice.isRecording ? (
                <button type="button" onClick={voice.stopRecording} className="px-3 py-1.5 rounded-full text-xs font-semibold bg-red-500/20 text-red-300 hover:bg-red-500/30">Stop</button>
              ) : (
                <button type="button" onClick={handleSendVoice} disabled={isSending} className="px-3 py-1.5 rounded-full text-xs font-semibold bg-[#3b82f6] text-white hover:bg-[#2563eb] disabled:opacity-50">Send</button>
              )}
            </div>
          </div>
        )}
        {showEmoji && (
          <div className="flex flex-wrap gap-2 bg-[#1a2332] border border-white/10 rounded-2xl p-3 mb-2">
            {QUICK_EMOJIS.map((emoji) => (
              <button key={emoji} type="button" onClick={() => appendEmoji(emoji)} className="text-xl hover:scale-110 transition-transform">{emoji}</button>
            ))}
          </div>
        )}
        <form onSubmit={onSubmit} className="flex items-end gap-1.5 bg-[#1a2332] border border-white/10 rounded-3xl p-1.5 shadow-xl">
          <input
            ref={fileInputRef}
            type="file"
            accept={ALLOWED_CHAT_ACCEPT}
            className="hidden"
            onChange={handleFilePick}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={voice.isRecording || voice.hasPreview || Boolean(editingMessage)}
            className="p-2.5 text-slate-400 hover:text-white transition-colors bg-[#253043] rounded-full shrink-0 disabled:opacity-40"
            title="Attach photo, video, or file"
          >
            <span className="material-symbols-outlined text-[20px]">attach_file</span>
          </button>
          <button type="button" onClick={() => setShowEmoji((v) => !v)} disabled={voice.isRecording || voice.hasPreview} className="p-2.5 text-slate-400 hover:text-white transition-colors bg-[#253043] rounded-full shrink-0 disabled:opacity-40">
            <span className="material-symbols-outlined text-[20px]">mood</span>
          </button>
          <button type="button" onClick={voice.isRecording ? voice.stopRecording : handleStartVoice} disabled={isSending || voice.hasPreview || Boolean(text.trim()) || Boolean(pendingAttachment) || Boolean(editingMessage)} className={`p-2.5 rounded-full shrink-0 transition-all disabled:opacity-40 ${voice.isRecording ? "bg-red-500 text-white shadow-[0_0_10px_rgba(239,68,68,0.5)]" : "text-slate-400 hover:text-white bg-[#253043]"}`}>
            <span className="material-symbols-outlined text-[20px]">{voice.isRecording ? "stop" : "mic"}</span>
          </button>
          <textarea
            value={text}
            onChange={(e) => handleTyping(e.target.value)}
            placeholder={editingMessage ? "Edit message..." : pendingAttachment ? "Add a caption..." : "Message..."}
            disabled={voice.isRecording || voice.hasPreview}
            className="flex-1 bg-transparent border-none text-white text-[15px] px-2 py-3 max-h-24 min-h-[44px] resize-none focus:outline-none hide-scrollbar leading-tight disabled:opacity-50"
            rows={1}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                onSubmit(e);
              }
            }}
          />
          <button
            type="submit"
            disabled={isSending || isEditing || (!text.trim() && !pendingAttachment) || voice.isRecording || voice.hasPreview}
            className={`p-2.5 rounded-full shrink-0 flex items-center justify-center transition-all ${
              text.trim() || pendingAttachment
                ? "bg-[#3b82f6] text-white shadow-[0_0_10px_rgba(59,130,246,0.6)] hover:bg-[#2563eb]"
                : "bg-[#253043] text-slate-500"
            }`}
          >
            <span className="material-symbols-outlined text-[20px] ml-0.5">{editingMessage ? "check" : "send"}</span>
          </button>
        </form>
      </footer>

      <AnimatePresence>
        {showOptions && (
          <ChatOptionsSheet
            conversation={conversation}
            onClose={() => setShowOptions(false)}
            onSearch={() => setShowSearch(true)}
            onMute={(hours) => chatMutation.mutateAsync({ type: "mute", hours }).then(() => toast({ title: hours ? "Notifications muted" : "Notifications unmuted" }))}
            onArchive={handleArchive}
            onThemeChange={(themeId) => chatMutation.mutateAsync({ type: "theme", theme: themeId }).then(() => toast({ title: "Theme updated" }))}
          />
        )}
        {forwardingMessage && (
          <ForwardMessageModal
            message={forwardingMessage}
            onForward={handleForward}
            onClose={() => setForwardingMessage(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
