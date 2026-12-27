import { useState, useRef, useEffect } from "react";
import { Link } from "react-router-dom";
import { useAIChat } from "@/hooks/useAIChat";
import { useToast } from "@/components/ui/use-toast";
import { motion, AnimatePresence } from "framer-motion";

const presets = [
  "Analyze my top post and suggest 3 follow-up hooks.",
  "Write a 20s reel script with strong retention.",
  "How should I price my PPV posts and 1:1 sessions?",
  "Build a 7-day posting schedule for growth.",
];

export default function AIChat() {
  const draftStorageKey = "ubirt.ai.promptDraft";
  const [prompt, setPrompt] = useState(() => localStorage.getItem(draftStorageKey) ?? "");
  const [includeCreatorContext, setIncludeCreatorContext] = useState(true);
  const [showThreads, setShowThreads] = useState(false);
  const [editingThreadId, setEditingThreadId] = useState(null);
  const [renameValue, setRenameValue] = useState("");

  const {
    data: messages = [],
    isLoading,
    threads,
    activeThreadId,
    activeThread,
    setActiveThreadId,
    streamingText,
    pendingUserText,
    askAi,
    retryLast,
    createThread,
    renameThread,
    deleteThread,
    meta,
    isAsking,
  } = useAIChat();
  const { toast } = useToast();
  const scrollRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isAsking, streamingText, pendingUserText]);

  const submitPrompt = async (value) => {
    const finalPrompt = value.trim();
    if (!finalPrompt || isAsking) return;
    setPrompt("");
    localStorage.removeItem(draftStorageKey);
    try {
      await askAi(finalPrompt, { includeCreatorContext });
    } catch (error) {
      toast({ title: "AI request failed", description: error.message, variant: "destructive" });
      setPrompt(finalPrompt);
    }
  };

  const handleNewThread = async () => {
    try {
      await createThread("New Creator Chat");
      setShowThreads(false);
    } catch (error) {
      toast({ title: "Could not create thread", description: error.message, variant: "destructive" });
    }
  };

  const handleSaveRename = async (threadId) => {
    if (!renameValue.trim()) {
      setEditingThreadId(null);
      return;
    }
    try {
      await renameThread(threadId, renameValue.trim());
    } finally {
      setEditingThreadId(null);
      setRenameValue("");
    }
  };

  return (
    <div className="flex flex-col h-[100dvh] bg-[#0a0f16] text-white overflow-hidden relative">
      {/* Background aesthetics */}
      <div className="absolute top-0 right-0 w-[60%] h-[40%] bg-[#8b5cf6]/10 blur-[150px] rounded-full pointer-events-none z-0" />
      <div className="absolute bottom-0 left-[-20%] w-[50%] h-[50%] bg-[#3b82f6]/10 blur-[150px] rounded-full pointer-events-none z-0" />

      {/* Header */}
      <header className="shrink-0 px-3 py-3 bg-[#101822]/85 backdrop-blur-xl border-b border-white/5 flex items-center justify-between z-20 shadow-sm relative">
        <div className="flex items-center gap-1">
          <Link to="/" className="text-[#3b82f6] flex items-center hover:bg-white/5 rounded-full p-1.5 transition-colors">
            <span className="material-symbols-outlined text-[22px]">arrow_back_ios</span>
          </Link>
          <button
            type="button"
            onClick={() => setShowThreads(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-200 transition-colors"
            title="Saved chat threads"
          >
            <span className="material-symbols-outlined text-[18px]">forum</span>
            <span className="hidden sm:inline">Threads</span>
            <span className="text-[10px] text-slate-400">({threads.length})</span>
          </button>
        </div>

        <div className="flex flex-col items-center max-w-[44%]">
          <div className="flex items-center gap-1.5">
            <div className="w-6 h-6 bg-gradient-to-br from-[#8b5cf6] to-[#3b82f6] rounded-lg flex items-center justify-center shadow-[0_0_10px_rgba(139,92,246,0.5)]">
              <span className="material-symbols-outlined text-[15px] text-white">smart_toy</span>
            </div>
            <h1 className="text-xs font-bold tracking-wide truncate">{meta?.title ?? "UBIRT AI Co-Pilot"}</h1>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setIncludeCreatorContext((v) => !v)}
            className={`px-2.5 py-1.5 rounded-full text-[11px] font-bold border transition-colors flex items-center gap-1 ${
              includeCreatorContext
                ? "bg-violet-500/20 border-violet-500/50 text-violet-200"
                : "bg-white/5 border-white/10 text-slate-400"
            }`}
            title="Include your recent creator analytics & top posts as AI context"
          >
            <span className="material-symbols-outlined text-[14px]">insights</span>
            <span className="hidden sm:inline">Creator Context</span>
          </button>
          <button
            type="button"
            onClick={() => retryLast(includeCreatorContext)}
            disabled={isAsking || messages.length === 0}
            className="text-slate-400 p-2 hover:bg-white/5 hover:text-white rounded-full transition-colors disabled:opacity-40"
            title="Retry Last Response"
          >
            <span className="material-symbols-outlined text-[20px]">refresh</span>
          </button>
          <button
            type="button"
            onClick={handleNewThread}
            className="text-slate-400 p-2 hover:bg-white/5 hover:text-white rounded-full transition-colors"
            title="New Thread"
          >
            <span className="material-symbols-outlined text-[20px]">add_comment</span>
          </button>
        </div>
      </header>

      {/* Scrollable Messages Area */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-6 flex flex-col gap-4 z-0 hide-scrollbar pb-44">
        {isLoading ? (
          <div className="flex items-center justify-center h-full">
            <div className="animate-spin-slow rounded-full h-8 w-8 border-t-2 border-b-2 border-[#8b5cf6]" />
          </div>
        ) : (
          <AnimatePresence>
            {messages.length === 0 && !isAsking && (
              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center justify-center h-full text-center px-4">
                <div className="w-20 h-20 bg-gradient-to-br from-[#8b5cf6]/20 to-[#3b82f6]/20 rounded-full flex items-center justify-center mb-4 border border-[#8b5cf6]/30">
                  <span className="material-symbols-outlined text-[40px] text-[#8b5cf6]">smart_toy</span>
                </div>
                <h2 className="text-xl font-bold mb-2">Your AI Creator Co-Pilot</h2>
                <p className="text-sm text-slate-400 max-w-xs">
                  {includeCreatorContext
                    ? "Creator Context is ON — I can inspect your recent views, engagement, and top posts to tailor growth advice."
                    : "Ask me to write scripts, hooks, titles, or monetization strategies."}
                </p>
              </motion.div>
            )}

            {messages.map((message) => {
              const isAi = message.role === "assistant";
              return (
                <motion.div
                  key={message.id}
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  layout
                  className={`flex max-w-[85%] ${isAi ? "self-start" : "self-end"}`}
                >
                  {isAi && (
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#8b5cf6] to-[#3b82f6] shrink-0 mr-3 flex items-center justify-center shadow-md">
                      <span className="material-symbols-outlined text-[16px] text-white">smart_toy</span>
                    </div>
                  )}
                  <div
                    className={`px-4 py-3 text-[15px] leading-relaxed shadow-sm relative group whitespace-pre-wrap ${
                      isAi
                        ? "bg-[#1a2332] text-slate-200 border border-white/10 rounded-2xl rounded-tl-sm"
                        : "bg-[#3b82f6] text-white rounded-2xl rounded-tr-sm"
                    }`}
                  >
                    {message.text}
                    {isAi && (
                      <button
                        type="button"
                        className="absolute -right-10 bottom-0 p-1.5 text-slate-400 hover:text-white bg-white/5 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                        onClick={() => {
                          navigator.clipboard.writeText(message.text);
                          toast({ title: "Copied to clipboard" });
                        }}
                      >
                        <span className="material-symbols-outlined text-[16px]">content_copy</span>
                      </button>
                    )}
                  </div>
                </motion.div>
              );
            })}

            {/* Optimistic pending user prompt while streaming */}
            {isAsking && pendingUserText && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="self-end flex max-w-[85%]">
                <div className="px-4 py-3 text-[15px] leading-relaxed bg-[#3b82f6] text-white rounded-2xl rounded-tr-sm whitespace-pre-wrap">
                  {pendingUserText}
                </div>
              </motion.div>
            )}

            {/* Live Streaming Bubble or Typing Indicator */}
            {isAsking && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="self-start flex max-w-[85%]"
              >
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#8b5cf6] to-[#3b82f6] shrink-0 mr-3 flex items-center justify-center shadow-[0_0_10px_rgba(139,92,246,0.6)]">
                  <span className="material-symbols-outlined text-[16px] text-white animate-pulse">smart_toy</span>
                </div>
                {streamingText ? (
                  <div className="bg-[#1a2332] text-slate-200 border border-violet-500/30 rounded-2xl rounded-tl-sm px-4 py-3 text-[15px] leading-relaxed whitespace-pre-wrap">
                    {streamingText}
                    <span className="inline-block w-1.5 h-4 bg-violet-400 ml-1 animate-pulse align-middle" />
                  </div>
                ) : (
                  <div className="bg-[#1a2332] border border-white/10 rounded-2xl rounded-tl-sm px-5 py-4 flex gap-1.5 shadow-sm items-center">
                    <motion.div className="w-1.5 h-1.5 bg-[#8b5cf6] rounded-full" animate={{ y: [0, -4, 0] }} transition={{ duration: 0.6, repeat: Infinity, delay: 0 }} />
                    <motion.div className="w-1.5 h-1.5 bg-[#8b5cf6] rounded-full" animate={{ y: [0, -4, 0] }} transition={{ duration: 0.6, repeat: Infinity, delay: 0.2 }} />
                    <motion.div className="w-1.5 h-1.5 bg-[#8b5cf6] rounded-full" animate={{ y: [0, -4, 0] }} transition={{ duration: 0.6, repeat: Infinity, delay: 0.4 }} />
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </div>

      {/* Input Area */}
      <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-[#0a0f16] via-[#0a0f16]/95 to-transparent pt-14 pb-[calc(1rem+env(safe-area-inset-bottom))] px-4 z-10">
        <div className="flex gap-2 overflow-x-auto hide-scrollbar mb-3 pb-1">
          {presets.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => submitPrompt(item)}
              disabled={isAsking}
              className="shrink-0 px-4 py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-full text-xs font-medium text-slate-300 transition-colors whitespace-nowrap shadow-lg backdrop-blur-md"
            >
              {item}
            </button>
          ))}
        </div>

        <form onSubmit={(e) => { e.preventDefault(); submitPrompt(prompt); }} className="flex items-end gap-2 bg-[#1a2332] border border-[#8b5cf6]/30 rounded-3xl p-1.5 shadow-[0_0_20px_rgba(139,92,246,0.1)] relative">
          <textarea
            value={prompt}
            onChange={(e) => {
              const next = e.target.value;
              setPrompt(next);
              localStorage.setItem(draftStorageKey, next);
            }}
            placeholder={includeCreatorContext ? "Ask using your creator analytics..." : "Ask UBIRT AI to brainstorm..."}
            className="flex-1 bg-transparent border-none text-white text-[15px] px-3 py-3 max-h-24 min-h-[44px] resize-none focus:outline-none hide-scrollbar leading-tight placeholder-slate-500"
            rows={1}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submitPrompt(prompt);
              }
            }}
          />
          <button
            type="submit"
            disabled={isAsking || !prompt.trim()}
            className={`p-2.5 rounded-full shrink-0 flex items-center justify-center transition-all ${
              prompt.trim() ? "bg-gradient-to-r from-[#8b5cf6] to-[#3b82f6] text-white shadow-[0_0_15px_rgba(139,92,246,0.6)] hover:scale-105" : "bg-[#253043] text-slate-500"
            }`}
          >
            <span className="material-symbols-outlined text-[20px] ml-0.5">arrow_upward</span>
          </button>
        </form>
      </div>

      {/* Saved Multi-Thread History Drawer */}
      <AnimatePresence>
        {showThreads && (
          <div
            className="fixed inset-0 z-[240] bg-black/65 backdrop-blur-sm flex"
            onClick={() => setShowThreads(false)}
          >
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 320, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="w-80 max-w-[85vw] h-full bg-[#101822] border-r border-white/10 p-4 flex flex-col"
            >
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-bold text-white">AI Chat History</h2>
                <button type="button" onClick={() => setShowThreads(false)} className="text-slate-400 hover:text-white p-1">
                  <span className="material-symbols-outlined text-[20px]">close</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleNewThread}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#8b5cf6] to-[#3b82f6] text-white text-xs font-bold flex items-center justify-center gap-1.5 mb-4"
              >
                <span className="material-symbols-outlined text-[18px]">add</span>
                New Thread
              </button>

              <div className="flex-1 overflow-y-auto space-y-1.5 hide-scrollbar">
                {threads.map((t) => {
                  const isActive = t.id === (activeThreadId || activeThread?.id);
                  const isEditingThis = editingThreadId === t.id;
                  return (
                    <div
                      key={t.id}
                      className={`group rounded-2xl p-3 border transition-colors ${
                        isActive
                          ? "bg-violet-500/15 border-violet-500/40"
                          : "bg-white/5 border-white/5 hover:bg-white/10"
                      }`}
                    >
                      {isEditingThis ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            handleSaveRename(t.id);
                          }}
                          className="flex items-center gap-1.5"
                        >
                          <input
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            className="flex-1 bg-[#0a0f16] border border-white/15 rounded-lg px-2 py-1 text-xs text-white"
                            autoFocus
                          />
                          <button type="submit" className="text-emerald-400 p-1">
                            <span className="material-symbols-outlined text-[16px]">check</span>
                          </button>
                        </form>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveThreadId(t.id);
                              setShowThreads(false);
                            }}
                            className="flex-1 text-left min-w-0"
                          >
                            <p className="text-xs font-bold text-white truncate">{t.title}</p>
                            <p className="text-[10px] text-slate-400 mt-0.5">
                              {t.messageCount ?? 0} messages
                            </p>
                          </button>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingThreadId(t.id);
                                setRenameValue(t.title);
                              }}
                              className="p-1 text-slate-400 hover:text-white"
                              title="Rename"
                            >
                              <span className="material-symbols-outlined text-[15px]">edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteThread(t.id)}
                              className="p-1 text-slate-400 hover:text-rose-400"
                              title="Delete"
                            >
                              <span className="material-symbols-outlined text-[15px]">delete</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
