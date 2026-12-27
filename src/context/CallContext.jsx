import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabaseClient";
import { isAblyRealtime, subscribeAblyCalls } from "@/lib/ablyClient";
import { getRealtimeProvider } from "@/lib/platformConfig";
import { startCall, startGroupCall, joinCall, endCall } from "@/lib/callsApi";
import { dataProvider } from "@/api/dataProvider";
import { useDailyCall } from "@/hooks/useDailyCall";
import IncomingCallSheet from "@/components/calls/IncomingCallSheet";
import ActiveCallOverlay from "@/components/calls/ActiveCallOverlay";

const CallContext = createContext(null);

function mapSession(row, userId) {
  if (!row) return null;
  const isGroupIncoming = Boolean(row.is_group && row.initiated_by !== userId && row.status === "ringing");
  return {
    id: row.id,
    conversationId: row.conversation_id,
    callType: row.call_type,
    status: row.status,
    roomUrl: row.daily_room_url,
    roomName: row.daily_room_name,
    initiatedBy: row.initiated_by,
    calleeId: row.callee_id,
    isIncoming: (row.callee_id === userId && row.status === "ringing") || isGroupIncoming,
    isOutgoing: row.initiated_by === userId,
    isGroup: Boolean(row.is_group),
  };
}

export function CallProvider({ children }) {
  const { user } = useAuth();
  const daily = useDailyCall();
  const [activeSession, setActiveSession] = useState(null);
  const [incomingSession, setIncomingSession] = useState(null);
  const [isBusy, setIsBusy] = useState(false);
  const callStartedAtRef = useRef(null);

  const clearSessions = useCallback(async () => {
    setActiveSession(null);
    setIncomingSession(null);
    callStartedAtRef.current = null;
    await daily.destroy();
  }, [daily]);

  const handleSessionRow = useCallback(
    (row) => {
      if (!user?.id || !row) return;
      const session = mapSession(row, user.id);
      if (!session) return;

      if (session.isIncoming) {
        setIncomingSession(session);
        return;
      }

      if (session.status === "ringing" && session.initiatedBy === user.id) {
        setActiveSession(session);
        return;
      }

      if (session.status === "active") {
        setIncomingSession(null);
        if (!callStartedAtRef.current) callStartedAtRef.current = Date.now();
        setActiveSession(session);
        return;
      }

      if (["ended", "declined", "missed", "cancelled"].includes(session.status)) {
        if (activeSession?.id === session.id || incomingSession?.id === session.id) {
          clearSessions();
        }
      }
    },
    [user?.id, activeSession?.id, incomingSession?.id, clearSessions]
  );

  useEffect(() => {
    if (!user?.id) return undefined;

    // Preferred zero-Supabase path: Ably private user call channel (`calls:{userId}`)
    if (isAblyRealtime()) {
      let unsub = null;
      let cancelled = false;
      subscribeAblyCalls(user.id, (row) => {
        if (!cancelled) handleSessionRow(row);
      })
        .then((fn) => {
          if (cancelled) fn?.();
          else unsub = fn;
        })
        .catch((err) => {
          console.warn("Ably call subscription failed:", err?.message || err);
        });
      return () => {
        cancelled = true;
        unsub?.();
      };
    }

    // Legacy Supabase Realtime fallback (only when explicitly on Supabase realtime)
    if (getRealtimeProvider() !== "supabase" || !isSupabaseConfigured()) return undefined;

    const supabase = getSupabase();
    const channel = supabase
      .channel(`calls:${user.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "call_sessions" },
        (payload) => {
          const row = payload.new;
          if (!row) return;
          if (row.initiated_by !== user.id && row.callee_id !== user.id) return;
          handleSessionRow(row);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id, handleSessionRow]);

  const placeCall = useCallback(
    async (conversationId, callType = "audio") => {
      setIsBusy(true);
      let callId = null;
      try {
        const result = await startCall({ conversationId, callType });
        callId = result.callId;
        const session = {
          id: result.callId,
          conversationId: result.conversationId || conversationId,
          callType: result.callType || callType,
          status: result.simulated ? "ringing" : result.status,
          roomUrl: result.roomUrl,
          roomName: result.roomName,
          initiatedBy: user?.id || "me",
          calleeId: null,
          isIncoming: false,
          isOutgoing: true,
          isGroup: false,
          simulated: Boolean(result.simulated),
        };
        callStartedAtRef.current = Date.now();
        setActiveSession(session);
        if (result.roomUrl && !result.simulated) {
          await daily.join({ roomUrl: result.roomUrl, token: result.token, startVideo: callType === "video" });
        }
        return session;
      } catch (err) {
        if (callId) {
          await endCall({ callId, status: "cancelled" }).catch(() => {});
          await clearSessions();
        }
        throw err;
      } finally {
        setIsBusy(false);
      }
    },
    [daily, user?.id, clearSessions]
  );

  const placeGroupCall = useCallback(
    async (conversationId, callType = "audio") => {
      setIsBusy(true);
      let callId = null;
      try {
        const result = await startGroupCall({ conversationId, callType });
        callId = result.callId;
        const session = {
          id: result.callId,
          conversationId: result.conversationId || conversationId,
          callType: result.callType || callType,
          status: "ringing",
          roomUrl: result.roomUrl,
          roomName: result.roomName,
          initiatedBy: user?.id || "me",
          calleeId: null,
          isIncoming: false,
          isOutgoing: true,
          isGroup: true,
          simulated: Boolean(result.simulated),
        };
        callStartedAtRef.current = Date.now();
        setActiveSession(session);
        if (result.roomUrl && !result.simulated) {
          await daily.join({ roomUrl: result.roomUrl, token: result.token, startVideo: callType === "video" });
        }
        return session;
      } catch (err) {
        if (callId) {
          await endCall({ callId, status: "cancelled" }).catch(() => {});
          await clearSessions();
        }
        throw err;
      } finally {
        setIsBusy(false);
      }
    },
    [daily, user?.id, clearSessions]
  );

  const acceptIncoming = useCallback(async () => {
    if (!incomingSession) return;
    setIsBusy(true);
    try {
      const result = await joinCall({ callId: incomingSession.id });
      callStartedAtRef.current = Date.now();
      setIncomingSession(null);
      setActiveSession({
        ...incomingSession,
        status: "active",
        roomUrl: result.roomUrl,
      });
      if (result.roomUrl && !result.simulated) {
        await daily.join({
          roomUrl: result.roomUrl,
          token: result.token,
          startVideo: incomingSession.callType === "video",
        });
      }
    } finally {
      setIsBusy(false);
    }
  }, [incomingSession, daily]);

  const declineIncoming = useCallback(async () => {
    if (!incomingSession) return;
    try {
      await endCall({ callId: incomingSession.id, status: "declined" });
      if (incomingSession.conversationId && dataProvider.logCallMessage) {
        await dataProvider
          .logCallMessage(incomingSession.conversationId, {
            callType: incomingSession.callType || "audio",
            status: "declined",
            durationSec: 0,
          })
          .catch(() => {});
      }
    } finally {
      setIncomingSession(null);
    }
  }, [incomingSession]);

  const hangUp = useCallback(async () => {
    const session = activeSession || incomingSession;
    if (!session) return;
    const durationSec = callStartedAtRef.current
      ? Math.max(0, Math.round((Date.now() - callStartedAtRef.current) / 1000))
      : 0;
    const finalStatus =
      session.status === "ringing" && !session.simulated ? "cancelled" : "ended";
    try {
      await endCall({
        callId: session.id,
        status: finalStatus,
      }).catch(() => {});
      if (session.conversationId && dataProvider.logCallMessage) {
        await dataProvider
          .logCallMessage(session.conversationId, {
            callType: session.callType || "audio",
            status: finalStatus === "cancelled" && durationSec < 3 ? "missed" : "completed",
            durationSec,
          })
          .catch(() => {});
      }
    } finally {
      await clearSessions();
    }
  }, [activeSession, incomingSession, clearSessions]);

  useEffect(() => {
    if (!activeSession?.isOutgoing || activeSession.status !== "ringing" || activeSession.simulated) return undefined;
    const timer = setTimeout(() => {
      hangUp();
    }, 45_000);
    return () => clearTimeout(timer);
  }, [activeSession?.id, activeSession?.isOutgoing, activeSession?.status, activeSession?.simulated, hangUp]);

  const value = useMemo(
    () => ({
      placeCall,
      placeGroupCall,
      acceptIncoming,
      declineIncoming,
      hangUp,
      activeSession,
      incomingSession,
      isBusy,
      daily,
    }),
    [placeCall, placeGroupCall, acceptIncoming, declineIncoming, hangUp, activeSession, incomingSession, isBusy, daily]
  );

  return (
    <CallContext.Provider value={value}>
      {children}
      {incomingSession ? (
        <IncomingCallSheet
          session={incomingSession}
          onAccept={acceptIncoming}
          onDecline={declineIncoming}
          isBusy={isBusy}
        />
      ) : null}
      {activeSession && (daily.isJoined || activeSession.status === "ringing" || activeSession.simulated) ? (
        <ActiveCallOverlay session={activeSession} onHangUp={hangUp} daily={daily} />
      ) : null}
    </CallContext.Provider>
  );
}

export function useCall() {
  const ctx = useContext(CallContext);
  if (!ctx) {
    throw new Error("useCall must be used within CallProvider");
  }
  return ctx;
}

/** Safe hook for optional call UI (returns null actions when provider missing). */
export function useCallOptional() {
  return useContext(CallContext);
}
