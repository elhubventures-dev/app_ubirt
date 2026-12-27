import { deleteDailyRoom } from "../daily.js";
import { publishCallEvents } from "../ablyPublish.js";
import {
  getConversationById,
  getConversationMemberIds,
  getDisplayNameById,
  getOpenCallSessions,
  isBlockedUsers,
  updateCallSession,
} from "./callStore.js";

const RING_STALE_MS = 45_000;
const ACTIVE_STALE_MS = 70 * 60 * 1000;

export async function expireStaleCalls(conversationId) {
  const now = Date.now();
  const ringCutoff = new Date(now - RING_STALE_MS).toISOString();
  const activeCutoff = new Date(now - ACTIVE_STALE_MS).toISOString();

  const openCalls = await getOpenCallSessions(conversationId);

  for (const session of openCalls ?? []) {
    const createdAt =
      session.created_at instanceof Date ? session.created_at.toISOString() : String(session.created_at || "");
    const startedAt =
      session.started_at instanceof Date ? session.started_at.toISOString() : String(session.started_at || "");

    let finalStatus = null;
    if (session.status === "ringing" && createdAt < ringCutoff) {
      finalStatus = "missed";
    } else if (session.status === "active") {
      const ref = startedAt || createdAt;
      if (ref < activeCutoff) finalStatus = "ended";
    }
    if (!finalStatus) continue;

    const updated = await updateCallSession(session.id, {
      status: finalStatus,
      endedAt: new Date().toISOString(),
    });
    await deleteDailyRoom(session.daily_room_name);
    if (updated) {
      await publishCallEvents([session.initiated_by, session.callee_id], updated);
    }
  }
}

/** Cancel a ringing call so the same caller can retry immediately. */
export async function cancelOutgoingRing(session, userId) {
  if (session.status !== "ringing" || session.initiated_by !== userId) return false;

  const updated = await updateCallSession(session.id, {
    status: "cancelled",
    endedAt: new Date().toISOString(),
  });
  await deleteDailyRoom(session.daily_room_name);
  if (updated) {
    await publishCallEvents([session.initiated_by, session.callee_id], updated);
  }
  return true;
}

export async function getDirectConversationPeer(conversationId, userId) {
  const conv = await getConversationById(conversationId);
  if (!conv || conv.type !== "direct") {
    return { error: { status: 400, message: "Calls are only supported in direct messages." } };
  }

  const memberIds = await getConversationMemberIds(conversationId);
  if (!memberIds.includes(userId)) {
    return { error: { status: 403, message: "You are not a member of this conversation." } };
  }

  const peerId = memberIds.find((id) => id !== userId);
  if (!peerId) {
    return { error: { status: 400, message: "Could not resolve call recipient." } };
  }

  return { peerId, conv };
}

export async function isBlockedBetween(userA, userB) {
  return isBlockedUsers(userA, userB);
}

export async function getProfileDisplayName(userId) {
  return getDisplayNameById(userId);
}
