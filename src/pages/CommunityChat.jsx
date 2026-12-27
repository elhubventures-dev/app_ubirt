import { useState, useRef, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useChatMessages, useConversation } from "@/hooks/useMessages";
import { useVoiceRecorder } from "@/hooks/useVoiceRecorder";
import { useToast } from "@/components/ui/use-toast";
import PageHeader from "@/components/layout/PageHeader";
import GroupSettingsSheet from "@/components/messages/GroupSettingsSheet";
import ChatMessageList from "@/components/messages/ChatMessageList";
import ChatOptionsSheet from "@/components/messages/ChatOptionsSheet";
import ForwardMessageModal from "@/components/messages/ForwardMessageModal";
import { getChatTheme } from "@/lib/chatThemes";
import { ALLOWED_CHAT_ACCEPT, validateChatAttachment } from "@/lib/uploadPolicy";
import { dataProvider } from "@/api/dataProvider";
import { useCall } from "@/context/CallContext";

const QUICK_EMOJIS = ["😀", "😂", "❤️", "🔥", "👍", "🎉", "😮", "🙏", "💯", "✨"];

export default function CommunityChat() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const draftKey = `ubirt.group.draft.${id}`;
  const [text, setText] = useState(() => localStorage.getItem(draftKey) || "");
  const [showEmoji, setShowEmoji] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [highlightedMessageId, setHighlightedMessageId] = useState(null);
  const [replyTo, setReplyTo] = useState(null);
  const [editingMessage, setEditingMessage] = useState(null);
  const [forwardingMessage, setForwardingMessage] = useState(null);
  const [pendingAttachment, setPendingAttachment] = useState(null);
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
    deleteMessage,
    isDeleting,
    toggleReaction,
    searchMessages,
    isTyping,
    typingUsers,
    onlineUsers,
    updateTyping,
  } = useChatMessages(id);
  const { toast } = useToast();
  const { placeGroupCall, isBusy: isCallBusy } = useCall();
  const theme = getChatTheme(conversation?.chatTheme);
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
    if (conversation && conversation.type === "direct") {
      navigate(`/chat/${id}`, { replace: true });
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
        setSearchResults(await searchMessages(searchQuery.trim()));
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
  };

  const handleStartEdit = (msg) => {
    setReplyTo(null);
    setEditingMessage(msg);
    setText(msg.text || "");
  };

  const handleForward = async (targetChatId, sourceMessage) => {
    try {
      await forwardMessage({ targetChatId, sourceMessage });
      toast({ title: "Message forwarded" });
    } catch (err) {
      toast({ title: "Forward failed", description: err.message, variant: "destructive" });
    }
  };

  const handleStartGroupCall = async (callType) => {
    try {
      await placeGroupCall(id, callType);
      toast({
        title: `Group ${callType} call started`,
        description: "Other members in this group can join now.",
      });
    } catch (err) {
      toast({ title: "Group call failed", description: err.message, variant: "destructive" });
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
      toast({
        title: "Microphone unavailable",
        description: err.message || "Allow microphone access to send voice messages.",
        variant: "destructive",
      });
    } finally {
      voiceStartRef.current = false;
    }
  };

  const handleSendVoice = async () => {
    if (!voice.blob || voice.blob.size < 500) {
      toast({ title: "Recording too short", variant: "destructive" });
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

  const handleSettingsUpdated = () => {
    refetchConversation();
    queryClient.invalidateQueries({ queryKey: ["conversations"] });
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

  const groupName = conversation?.name ?? "Group";
  const memberCount = conversation?.memberCount ?? conversation?.members?.length ?? 0;
  const onlineCount = onlineUsers?.length ?? 0;
  const typingLabel =
    typingUsers?.length > 1
      ? `${typingUsers.slice(0, 2).join(", ")} are typing...`
      : typingUsers?.length === 1
        ? `${typingUsers[0]} is typing...`
        : "Someone is typing...";

  return (
    <div className={`flex flex-col h-[100dvh] ${theme.page} text-white overflow-hidden relative`}>
      <PageHeader
        backTo="/messages"
        centerInteractive
        center={
          <button type="button" onClick={() => setShowSettings(true)} className="flex flex-col items-center cursor-pointer hover:opacity-90">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#3b82f6] to-purple-500 overflow-hidden shadow-sm mb-1 flex items-center justify-center">
              {conversation?.avatar ? (
                <img src={conversation.avatar} alt="" className="w-full h-full object-cover" />
              ) : (
                <span className="material-symbols-outlined text-white text-[20px]">groups</span>
              )}
            </div>
            <h1 className="text-xs font-semibold tracking-wide max-w-[160px] truncate">{groupName}</h1>
            <span className="text-[9px] text-slate-400 font-medium">
              {memberCount} member{memberCount !== 1 ? "s" : ""}
              {onlineCount > 0 ? ` · ${onlineCount} online` : ""}
            </span>
          </button>
        }
        right={
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              disabled={isCallBusy}
              onClick={() => handleStartGroupCall("audio")}
              className="min-w-9 min-h-9 flex items-center justify-center text-slate-300 hover:bg-white/5 rounded-full transition-colors disabled:opacity-40"
              aria-label="Group audio call"
              title="Start group audio call"
            >
              <span className="material-symbols-outlined text-[21px]">call</span>
            </button>
            <button
              type="button"
              disabled={isCallBusy}
              onClick={() => handleStartGroupCall("video")}
              className="min-w-9 min-h-9 flex items-center justify-center text-slate-300 hover:bg-white/5 rounded-full transition-colors disabled:opacity-40"
              aria-label="Group video call"
              title="Start group video call"
            >
              <span className="material-symbols-outlined text-[21px]">videocam</span>
            </button>
            <button
              type="button"
              onClick={() => setShowOptions(true)}
              className="min-w-9 min-h-9 flex items-center justify-center text-slate-400 hover:bg-white/5 rounded-full transition-colors"
            >
              <span className="material-symbols-outlined text-[22px]">more_horiz</span>
            </button>
          </div>
        }
        className={theme.header}
      />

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
                  <span className="truncate">{msg.senderName}: {msg.text}</span>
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
        isGroup
        menuMessageId={menuMessageId}
        setMenuMessageId={setMenuMessageId}
        highlightedMessageId={highlightedMessageId}
        onReply={(msg) => { setEditingMessage(null); setReplyTo(msg); }}
        onEdit={handleStartEdit}
        onForward={setForwardingMessage}
        onDelete={handleDeleteMessage}
        onToggleReaction={(messageId, emoji) => toggleReaction({ messageId, emoji })}
        isDeleting={isDeleting}
        isTyping={isTyping}
        typingLabel={typingLabel}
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
          <div className="mb-2 flex items-center justify-between gap-2 bg-[#1a2332] border border-white/10 rounded-2xl p-2.5">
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
                <button type="button" onClick={voice.stopRecording} className="px-3 py-1.5 rounded-full text-xs font-semibold bg-red-500/20 text-red-300">Stop</button>
              ) : (
                <button type="button" onClick={handleSendVoice} disabled={isSending} className="px-3 py-1.5 rounded-full text-xs font-semibold bg-[#3b82f6] text-white disabled:opacity-50">Send</button>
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
            className="p-2.5 text-slate-400 hover:text-white bg-[#253043] rounded-full shrink-0 disabled:opacity-40"
            title="Attach photo, video, or file"
          >
            <span className="material-symbols-outlined text-[20px]">attach_file</span>
          </button>
          <button type="button" onClick={() => setShowEmoji((v) => !v)} disabled={voice.isRecording || voice.hasPreview} className="p-2.5 text-slate-400 hover:text-white bg-[#253043] rounded-full shrink-0 disabled:opacity-40">
            <span className="material-symbols-outlined text-[20px]">mood</span>
          </button>
          <button type="button" onClick={voice.isRecording ? voice.stopRecording : handleStartVoice} disabled={isSending || voice.hasPreview || Boolean(text.trim()) || Boolean(pendingAttachment) || Boolean(editingMessage)} className={`p-2.5 rounded-full shrink-0 disabled:opacity-40 ${voice.isRecording ? "bg-red-500 text-white" : "text-slate-400 bg-[#253043]"}`}>
            <span className="material-symbols-outlined text-[20px]">{voice.isRecording ? "stop" : "mic"}</span>
          </button>
          <textarea
            value={text}
            onChange={(e) => handleTyping(e.target.value)}
            placeholder={editingMessage ? "Edit message..." : pendingAttachment ? "Add a caption..." : "Message the group..."}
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
            className={`p-2.5 rounded-full shrink-0 ${text.trim() || pendingAttachment ? "bg-[#3b82f6] text-white" : "bg-[#253043] text-slate-500"}`}
          >
            <span className="material-symbols-outlined text-[20px] ml-0.5">{editingMessage ? "check" : "send"}</span>
          </button>
        </form>
      </footer>

      <AnimatePresence>
        {showSettings && conversation?.type === "group" && (
          <GroupSettingsSheet
            conversation={conversation}
            onClose={() => setShowSettings(false)}
            onUpdated={handleSettingsUpdated}
            onLeave={() => navigate("/messages", { replace: true })}
          />
        )}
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
