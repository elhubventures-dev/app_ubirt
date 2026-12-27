import { useEffect, useState } from "react";
import { dataProvider } from "@/api/dataProvider";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export function useAIChat() {
  const queryClient = useQueryClient();
  const [activeThreadId, setActiveThreadId] = useState(null);
  const [streamingText, setStreamingText] = useState("");
  const [pendingUserText, setPendingUserText] = useState("");

  const threadsQuery = useQuery({
    queryKey: ["ai-threads"],
    queryFn: () => dataProvider.getAiThreads(),
  });

  const threads = threadsQuery.data ?? [];

  useEffect(() => {
    if (!activeThreadId && threads.length > 0) {
      setActiveThreadId(threads[0].id);
    } else if (activeThreadId && threads.length > 0 && !threads.some((t) => t.id === activeThreadId)) {
      setActiveThreadId(threads[0].id);
    }
  }, [activeThreadId, threads]);

  const messagesQuery = useQuery({
    queryKey: ["ai-chat", activeThreadId],
    queryFn: () => dataProvider.getAiThreadMessages(activeThreadId),
    enabled: Boolean(activeThreadId),
  });

  const activeThread = threads.find((t) => t.id === activeThreadId) ?? threads[0] ?? null;

  const createThreadMutation = useMutation({
    mutationFn: (title) => dataProvider.createAiThread(title || "New Creator Chat"),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["ai-threads"] });
      if (created?.id) setActiveThreadId(created.id);
    },
  });

  const renameThreadMutation = useMutation({
    mutationFn: ({ threadId, title }) => dataProvider.renameAiThread(threadId, title),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["ai-threads"] }),
  });

  const deleteThreadMutation = useMutation({
    mutationFn: (threadId) => dataProvider.deleteAiThread(threadId),
    onSuccess: (_res, deletedId) => {
      if (deletedId === activeThreadId) setActiveThreadId(null);
      queryClient.invalidateQueries({ queryKey: ["ai-threads"] });
    },
  });

  const askMutation = useMutation({
    mutationFn: async ({ prompt, includeCreatorContext = false }) => {
      let threadId = activeThreadId;
      if (!threadId) {
        const created = await dataProvider.createAiThread(prompt.slice(0, 36));
        threadId = created.id;
        setActiveThreadId(threadId);
      }

      let creatorContext = null;
      if (includeCreatorContext && dataProvider.getCreatorAnalytics) {
        try {
          const analytics = await dataProvider.getCreatorAnalytics(28);
          creatorContext = {
            followers: analytics?.followers ?? analytics?.stats?.followers ?? 0,
            views: analytics?.totalViews ?? analytics?.views ?? 0,
            engagementRate: analytics?.engagementRate ?? 0,
            topPosts: (analytics?.topPosts ?? []).slice(0, 3).map((p) => ({
              title: p.title || p.caption || "Untitled",
              views: p.views ?? 0,
              likes: p.likes ?? 0,
            })),
          };
        } catch {
          creatorContext = null;
        }
      }

      const history = (messagesQuery.data ?? []).slice(-10).map((m) => ({
        role: m.role,
        content: m.text,
      }));

      setPendingUserText(prompt);
      setStreamingText("");
      try {
        return await dataProvider.askAiInThread(threadId, prompt, {
          creatorContext,
          history,
          onChunk: (partial) => setStreamingText(partial),
        });
      } finally {
        setPendingUserText("");
        setStreamingText("");
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ai-chat", activeThreadId] });
      queryClient.invalidateQueries({ queryKey: ["ai-threads"] });
    },
  });

  const retryLast = async (includeCreatorContext = false) => {
    const list = messagesQuery.data ?? [];
    const lastUser = [...list].reverse().find((m) => m.role === "user");
    if (!lastUser) return null;
    return askMutation.mutateAsync({ prompt: lastUser.text, includeCreatorContext });
  };

  return {
    ...messagesQuery,
    threads,
    activeThreadId,
    activeThread,
    meta: activeThread ? { title: activeThread.title } : { title: "UBIRT AI Co-Pilot" },
    setActiveThreadId,
    streamingText,
    pendingUserText,
    askAi: (prompt, options = {}) =>
      askMutation.mutateAsync({
        prompt,
        includeCreatorContext: Boolean(options.includeCreatorContext),
      }),
    retryLast,
    createThread: createThreadMutation.mutateAsync,
    renameThread: (threadId, title) => renameThreadMutation.mutateAsync({ threadId, title }),
    deleteThread: deleteThreadMutation.mutateAsync,
    clearConversation: () =>
      activeThreadId ? deleteThreadMutation.mutateAsync(activeThreadId) : Promise.resolve(),
    isAsking: askMutation.isPending,
    isLoadingThreads: threadsQuery.isLoading,
  };
}
