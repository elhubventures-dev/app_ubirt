import { useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import VoiceMessageBubble from "@/components/messages/VoiceMessageBubble";
import MessageMeta from "@/components/messages/MessageMeta";
import SharedPostBubble from "@/components/messages/SharedPostBubble";
import { REACTION_EMOJIS } from "@/lib/chatThemes";

const URL_REGEX = /https?:\/\/[^\s<>()]+/gi;

function extractFirstSafeUrl(text) {
  if (!text || typeof text !== "string") return null;
  const match = text.match(URL_REGEX)?.[0];
  if (!match) return null;
  try {
    const parsed = new URL(match);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return {
      href: parsed.href,
      host: parsed.hostname.replace(/^www\./, ""),
      path: `${parsed.pathname}${parsed.search}`.slice(0, 60) || "/",
    };
  } catch {
    return null;
  }
}

function formatBytes(bytes) {
  if (!bytes || Number.isNaN(Number(bytes))) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function ReplyQuote({ replyTo, isMe }) {
  if (!replyTo) return null;
  return (
    <div
      className={`mb-2 pl-2 border-l-2 text-xs opacity-90 ${
        isMe ? "border-white/40 text-white/90" : "border-[#3b82f6]/60 text-slate-300"
      }`}
    >
      <p className="font-semibold truncate">{replyTo.senderName ?? "Message"}</p>
      <p className="truncate">
        {replyTo.mediaType === "audio"
          ? "Voice message"
          : replyTo.mediaType === "image"
            ? "Photo"
            : replyTo.mediaType === "video"
              ? "Video"
              : replyTo.mediaType === "file"
                ? replyTo.fileName || "File attachment"
                : replyTo.text || "Message"}
      </p>
    </div>
  );
}

function ReactionPills({ reactions, isMe, onToggle, messageId }) {
  if (!reactions?.length) return null;
  return (
    <div className={`flex flex-wrap gap-1 mt-1 ${isMe ? "justify-end" : "justify-start"}`}>
      {reactions.map((r) => (
        <button
          key={r.emoji}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggle?.(messageId, r.emoji);
          }}
          className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[11px] border ${
            r.mine
              ? "bg-[#3b82f6]/20 border-[#3b82f6]/40 text-white"
              : "bg-[#1a2332] border-white/10 text-slate-200"
          }`}
        >
          <span>{r.emoji}</span>
          <span>{r.count}</span>
        </button>
      ))}
    </div>
  );
}

function LinkPreviewCard({ urlInfo, isMe }) {
  if (!urlInfo) return null;
  return (
    <a
      href={urlInfo.href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      className={`mt-2 flex items-center gap-2.5 p-2.5 rounded-xl border transition-colors ${
        isMe
          ? "bg-black/20 border-white/20 hover:bg-black/30 text-white"
          : "bg-[#111926] border-white/10 hover:bg-white/5 text-slate-200"
      }`}
    >
      <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
        <span className="material-symbols-outlined text-[18px]">link</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold truncate">{urlInfo.host}</p>
        <p className="text-[11px] opacity-75 truncate">{urlInfo.path}</p>
      </div>
      <span className="material-symbols-outlined text-[16px] opacity-70 shrink-0">open_in_new</span>
    </a>
  );
}

function AttachmentContent({ message, isMe, onUnlockPpv }) {
  const isLocked = Boolean(
    message.ppvPriceCoins > 0 && !message.ppvUnlocked && !isMe
  );

  if (isLocked) {
    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-56 sm:w-64 rounded-2xl bg-gradient-to-br from-amber-500/20 via-[#151e2e] to-violet-500/20 border border-amber-400/30 p-4 text-center space-y-2.5"
      >
        <div className="w-11 h-11 rounded-full bg-amber-500/20 text-amber-300 flex items-center justify-center mx-auto">
          <span className="material-symbols-outlined text-[24px]">lock</span>
        </div>
        <div>
          <p className="text-xs font-bold text-white">Locked {message.mediaType || "media"}</p>
          <p className="text-[11px] text-slate-300 mt-0.5">
            Unlock once to view forever
          </p>
        </div>
        <button
          type="button"
          onClick={() => onUnlockPpv?.(message)}
          className="w-full py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-black text-xs font-black transition-colors"
        >
          Unlock for {message.ppvPriceCoins} coins
        </button>
      </div>
    );
  }

  if (message.mediaType === "audio" && message.mediaUrl) {
    return (
      <VoiceMessageBubble
        url={message.mediaUrl}
        isMe={isMe}
        durationSeconds={message.mediaDuration ?? 0}
      />
    );
  }

  if (message.mediaType === "image" && message.mediaUrl) {
    return (
      <div className="space-y-1.5" onClick={(e) => e.stopPropagation()}>
        <a href={message.mediaUrl} target="_blank" rel="noopener noreferrer" className="block">
          <img
            src={message.mediaUrl}
            alt={message.fileName || "Photo"}
            className="rounded-xl max-h-64 max-w-[240px] sm:max-w-[280px] object-cover border border-white/10"
          />
        </a>
        {message.ppvPriceCoins > 0 && isMe && (
          <span className="inline-flex items-center gap-1 text-[10px] text-amber-200 font-semibold">
            <span className="material-symbols-outlined text-[12px]">lock</span>
            PPV · {message.ppvPriceCoins} coins
          </span>
        )}
      </div>
    );
  }

  if (message.mediaType === "video" && message.mediaUrl) {
    return (
      <div className="space-y-1.5" onClick={(e) => e.stopPropagation()}>
        <video
          src={message.mediaUrl}
          controls
          playsInline
          className="rounded-xl max-h-64 max-w-[250px] sm:max-w-[290px] bg-black border border-white/10"
        />
        {message.ppvPriceCoins > 0 && isMe && (
          <span className="inline-flex items-center gap-1 text-[10px] text-amber-200 font-semibold">
            <span className="material-symbols-outlined text-[12px]">lock</span>
            PPV · {message.ppvPriceCoins} coins
          </span>
        )}
      </div>
    );
  }

  if (message.mediaType === "file" && message.mediaUrl) {
    return (
      <a
        href={message.mediaUrl}
        target="_blank"
        rel="noopener noreferrer"
        download={message.fileName || undefined}
        onClick={(e) => e.stopPropagation()}
        className={`flex items-center gap-2.5 p-2.5 rounded-xl border ${
          isMe
            ? "bg-black/20 border-white/20 text-white"
            : "bg-[#111926] border-white/10 text-slate-200"
        }`}
      >
        <div className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
          <span className="material-symbols-outlined text-[20px]">description</span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold truncate">{message.fileName || "Attachment"}</p>
          {message.fileSize ? (
            <p className="text-[10px] opacity-75">{formatBytes(message.fileSize)}</p>
          ) : null}
        </div>
        <span className="material-symbols-outlined text-[18px] opacity-80 shrink-0">download</span>
      </a>
    );
  }

  return null;
}

export default function ChatMessageList({
  messages,
  isLoading,
  scrollRef,
  conversation,
  theme,
  isGroup = false,
  menuMessageId,
  setMenuMessageId,
  highlightedMessageId = null,
  onReply,
  onEdit,
  onForward,
  onUnlockPpv,
  onDelete,
  onToggleReaction,
  isDeleting,
  isTyping,
  typingLabel = "Typing...",
}) {
  useEffect(() => {
    if (!menuMessageId) return undefined;
    const closeMenu = () => setMenuMessageId(null);
    document.addEventListener("click", closeMenu);
    return () => document.removeEventListener("click", closeMenu);
  }, [menuMessageId, setMenuMessageId]);

  const meBubble = theme?.meBubble ?? "bg-[#3b82f6] text-white";
  const otherBubble = theme?.otherBubble ?? "bg-[#202938] text-slate-100 border border-white/5";
  const peerLastReadAt = conversation?.peerLastReadAt;
  const memberReads = conversation?.memberReads ?? [];
  const showReceipts = isGroup
    ? true
    : conversation?.peerShowReadReceipts !== false;

  return (
    <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 pt-3 pb-4 flex flex-col gap-1 z-0 hide-scrollbar">
      {isLoading ? (
        <div className="flex items-center justify-center h-full">
          <div className="animate-spin-slow rounded-full h-8 w-8 border-t-2 border-b-2 border-[#3b82f6]" />
        </div>
      ) : (
        <AnimatePresence>
          {messages.map((message, i) => {
            // In-chat call history bubble
            if (message.isCallLog) {
              const callType = message.callMeta?.callType === "video" ? "videocam" : "call";
              const isMissed = message.callMeta?.status === "missed" || message.callMeta?.status === "declined";
              return (
                <div
                  key={message.id}
                  data-message-id={message.id}
                  className="self-center my-2 px-3.5 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs text-slate-300 flex items-center gap-2"
                >
                  <span
                    className={`material-symbols-outlined text-[16px] ${
                      isMissed ? "text-rose-400" : "text-emerald-400"
                    }`}
                  >
                    {isMissed ? "phone_missed" : callType}
                  </span>
                  <span className="font-semibold">{message.text}</span>
                  {message.timestamp ? (
                    <span className="text-[10px] text-slate-500">· {message.timestamp}</span>
                  ) : null}
                </div>
              );
            }

            const isMe = message.role === "me";
            const nextMsg = messages[i + 1];
            const prevMsg = messages[i - 1];
            const sameSenderNext = nextMsg && !nextMsg.isCallLog && nextMsg.senderId === message.senderId;
            const sameSenderPrev = prevMsg && !prevMsg.isCallLog && prevMsg.senderId === message.senderId;
            const isLastInGroup = !sameSenderNext;
            const isFirstInGroup = !sameSenderPrev;
            const senderName = isMe ? "You" : message.senderName ?? "Member";
            const senderAvatar =
              message.senderAvatar ||
              `https://api.dicebear.com/9.x/notionists/svg?seed=${message.senderId || senderName}`;
            const isHighlighted = highlightedMessageId === message.id;
            const urlInfo = extractFirstSafeUrl(message.text);
            const hasMedia = Boolean(message.mediaType && (message.mediaUrl || message.ppvPriceCoins > 0));
            const showBodyText = Boolean(
              message.text &&
                message.text !== "Shared a post" &&
                !(hasMedia && ["Photo", "Video", "File attachment", "Voice message"].includes(message.text))
            );

            return (
              <motion.div
                key={message.id}
                data-message-id={message.id}
                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                layout
                className={`flex max-w-[85%] ${isMe ? "self-end" : "self-start"} ${!isLastInGroup ? "mb-0.5" : "mb-3"} ${
                  isHighlighted ? "ring-2 ring-amber-400 rounded-2xl p-1 bg-amber-400/10 transition-all" : ""
                }`}
              >
                {isGroup && !isMe && isFirstInGroup && (
                  <div className="w-8 h-8 rounded-full bg-slate-800 overflow-hidden mr-2 shrink-0 mt-1">
                    <img src={senderAvatar} alt="" className="w-full h-full object-cover" />
                  </div>
                )}
                {isGroup && !isMe && !isFirstInGroup && <div className="w-8 mr-2 shrink-0" />}

                <div
                  className={`relative flex flex-col ${isMe ? "items-end" : "items-start"} ${
                    !isGroup ? "max-w-full w-full" : ""
                  }`}
                >
                  {isGroup && !isMe && isFirstInGroup && (
                    <span className="text-[10px] text-slate-400 mb-1 ml-1 font-semibold">{senderName}</span>
                  )}

                  <div
                    role="button"
                    tabIndex={0}
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuMessageId((current) => (current === message.id ? null : message.id));
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setMenuMessageId((current) => (current === message.id ? null : message.id));
                      }
                    }}
                    className={`px-4 py-2.5 text-[15px] leading-relaxed shadow-sm cursor-pointer ${isMe ? meBubble : otherBubble} ${
                      isMe
                        ? `${isFirstInGroup ? "rounded-tl-2xl" : "rounded-tl-lg"} ${isFirstInGroup ? "rounded-tr-2xl" : "rounded-tr-lg"} ${isLastInGroup ? "rounded-br-sm" : "rounded-br-lg"} ${isLastInGroup ? "rounded-bl-2xl" : "rounded-bl-lg"}`
                        : `${isFirstInGroup ? "rounded-tr-2xl" : "rounded-tr-lg"} ${isFirstInGroup ? "rounded-tl-2xl" : "rounded-tl-lg"} ${isLastInGroup ? "rounded-bl-sm" : "rounded-bl-lg"} ${isLastInGroup ? "rounded-br-2xl" : "rounded-br-lg"}`
                    }`}
                  >
                    {message.forwardedFromId && (
                      <p className="text-[10px] italic opacity-75 mb-1 flex items-center gap-1">
                        <span className="material-symbols-outlined text-[12px]">forward</span>
                        Forwarded
                      </p>
                    )}

                    <ReplyQuote replyTo={message.replyTo} isMe={isMe} />

                    {message.sharedPost ? (
                      <SharedPostBubble post={message.sharedPost} isMe={isMe} />
                    ) : (
                      <>
                        {hasMedia && (
                          <div className={showBodyText ? "mb-2" : ""}>
                            <AttachmentContent
                              message={message}
                              isMe={isMe}
                              onUnlockPpv={onUnlockPpv}
                            />
                          </div>
                        )}
                        {showBodyText ? (
                          <p className="whitespace-pre-wrap break-words">
                            {message.text}
                            {message.editedAt ? (
                              <span className="ml-1.5 text-[10px] opacity-70 italic">(edited)</span>
                            ) : null}
                          </p>
                        ) : null}
                        {showBodyText && urlInfo ? (
                          <LinkPreviewCard urlInfo={urlInfo} isMe={isMe} />
                        ) : null}
                      </>
                    )}
                  </div>

                  <ReactionPills
                    reactions={message.reactions}
                    isMe={isMe}
                    messageId={message.id}
                    onToggle={onToggleReaction}
                  />

                  <AnimatePresence>
                    {menuMessageId === message.id && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.95, y: 4 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: 4 }}
                        className={`absolute z-20 top-full mt-1 ${isMe ? "right-0" : "left-0"}`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex flex-col gap-1 min-w-[205px]">
                          <div className="flex gap-1 px-2 py-2 rounded-xl bg-[#1a2332] border border-white/10 shadow-lg">
                            {REACTION_EMOJIS.map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => {
                                  onToggleReaction?.(message.id, emoji);
                                  setMenuMessageId(null);
                                }}
                                className="text-lg hover:scale-110 transition-transform p-0.5"
                              >
                                {emoji}
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              onReply?.(message);
                              setMenuMessageId(null);
                            }}
                            className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#1a2332] border border-white/10 text-slate-200 text-xs font-semibold hover:bg-white/5 shadow-lg"
                          >
                            <span className="material-symbols-outlined text-[16px]">reply</span>
                            Reply
                          </button>
                          {isMe && onEdit && message.text && (
                            <button
                              type="button"
                              onClick={() => {
                                onEdit(message);
                                setMenuMessageId(null);
                              }}
                              className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#1a2332] border border-white/10 text-slate-200 text-xs font-semibold hover:bg-white/5 shadow-lg"
                            >
                              <span className="material-symbols-outlined text-[16px]">edit</span>
                              Edit message
                            </button>
                          )}
                          {onForward && (
                            <button
                              type="button"
                              onClick={() => {
                                onForward(message);
                                setMenuMessageId(null);
                              }}
                              className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#1a2332] border border-white/10 text-slate-200 text-xs font-semibold hover:bg-white/5 shadow-lg"
                            >
                              <span className="material-symbols-outlined text-[16px]">forward</span>
                              Forward
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => onDelete?.(message.id, "me")}
                            className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#1a2332] border border-white/10 text-slate-200 text-xs font-semibold hover:bg-white/5 disabled:opacity-50 shadow-lg"
                          >
                            <span className="material-symbols-outlined text-[16px]">visibility_off</span>
                            Delete for me
                          </button>
                          {isMe && (
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => onDelete?.(message.id, "everyone")}
                              className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#1a2332] border border-white/10 text-red-400 text-xs font-semibold hover:bg-red-500/10 disabled:opacity-50 shadow-lg"
                            >
                              <span className="material-symbols-outlined text-[16px]">delete</span>
                              Delete for everyone
                            </button>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {isLastInGroup && (
                    <MessageMeta
                      message={message}
                      isMe={isMe}
                      showStatus={isMe && showReceipts}
                      peerLastReadAt={peerLastReadAt}
                      isGroup={isGroup}
                      memberReads={memberReads}
                    />
                  )}
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      )}

      <AnimatePresence>
        {isTyping && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="px-4 pb-2 text-[10px] text-slate-400 font-medium flex items-center gap-1"
          >
            <div className="flex gap-0.5">
              <span className="w-1 h-1 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: "0ms" }} />
              <span className="w-1 h-1 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: "150ms" }} />
              <span className="w-1 h-1 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: "300ms" }} />
            </div>
            {typingLabel}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
