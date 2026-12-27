import { authenticateRequest } from "../payment/auth.js";
import { deleteDailyRoom } from "../daily.js";
import { publishCallEvents } from "../ablyPublish.js";
import { getCallSessionById, updateCallSession } from "./callStore.js";

const VALID_STATUS = new Set(["ended", "declined", "missed", "cancelled"]);

export async function handleEndCall(req, res) {
  const auth = await authenticateRequest(req);
  if (auth.error) {
    return res.status(auth.error.status).json({ error: auth.error.message });
  }

  const { callId, status = "ended" } = req.body ?? {};
  if (!callId) {
    return res.status(400).json({ error: "callId is required" });
  }
  if (!VALID_STATUS.has(status)) {
    return res.status(400).json({ error: "Invalid call status" });
  }

  try {
    const session = await getCallSessionById(callId);
    if (!session) {
      return res.status(404).json({ error: "Call not found" });
    }

    const isParticipant =
      session.initiated_by === auth.user.id || session.callee_id === auth.user.id;
    if (!isParticipant) {
      return res.status(403).json({ error: "Not allowed to end this call" });
    }

    let finalStatus = status;
    if (session.status === "ringing" && status === "ended") {
      finalStatus = session.initiated_by === auth.user.id ? "cancelled" : "declined";
    }

    const updated = await updateCallSession(callId, {
      status: finalStatus,
      endedAt: new Date().toISOString(),
    });

    await deleteDailyRoom(session.daily_room_name);
    if (updated) {
      await publishCallEvents([session.initiated_by, session.callee_id], updated);
    }

    return res.status(200).json({
      callId: updated.id,
      status: updated.status,
      conversationId: updated.conversation_id,
    });
  } catch (error) {
    console.error("Call end failed:", error);
    return res.status(500).json({ error: error.message || "Failed to end call" });
  }
}
