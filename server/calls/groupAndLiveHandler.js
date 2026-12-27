import { authenticateRequest } from "../payment/auth.js";
import { createDailyMeetingToken, createDailyRoom, deleteDailyRoom, isDailyConfigured } from "../daily.js";
import { publishCallEvents, publishChatEvent } from "../ablyPublish.js";
import {
  endLiveRoomRecord,
  getConversationMemberIds,
  getLiveRoomById,
  insertCallLogMessage,
  insertLiveRoom,
} from "./callStore.js";
import { getProfileDisplayName } from "./helpers.js";

function parseBody(req) {
  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      return null;
    }
  }
  return body && typeof body === "object" ? body : {};
}

export async function handleGroupCallStart(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const auth = await authenticateRequest(req);
  if (auth.error) return res.status(auth.error.status).json({ error: auth.error.message });

  const body = parseBody(req);
  if (!body) return res.status(400).json({ error: "Invalid JSON" });

  const { conversationId, callType = "audio" } = body;
  if (!conversationId) return res.status(400).json({ error: "conversationId is required" });
  if (!["audio", "video"].includes(callType)) {
    return res.status(400).json({ error: "callType must be audio or video" });
  }

  try {
    const memberIds = await getConversationMemberIds(conversationId);
    if (!memberIds.includes(auth.user.id)) {
      return res.status(403).json({ error: "You are not a member of this group." });
    }

    if (!isDailyConfigured()) {
      return res.status(200).json({
        callId: `group-call-${Date.now()}`,
        conversationId,
        callType,
        status: "active",
        roomName: `ubirt-grp-${conversationId.slice(0, 8)}`,
        roomUrl: null,
        token: null,
        simulated: true,
      });
    }

    const roomName = `ubirt-grp-${conversationId.slice(0, 8)}-${Date.now().toString(36)}`;
    const room = await createDailyRoom({ roomName, callType, maxParticipants: 16 });
    const displayName = await getProfileDisplayName(auth.user.id);
    const token = await createDailyMeetingToken({
      roomName: room.name,
      userName: displayName,
      isOwner: true,
      callType,
    });

    const logMsg = await insertCallLogMessage({
      conversationId,
      senderId: auth.user.id,
      body: callType === "video" ? "Started a group video call" : "Started a group audio call",
      callMeta: { callType, status: "active", roomUrl: room.url, roomName: room.name },
    });

    if (logMsg) {
      await publishChatEvent(conversationId, "message", logMsg);
    }

    // Notify group members via Ably call signaling
    const otherMembers = memberIds.filter((uid) => uid !== auth.user.id);
    await publishCallEvents(otherMembers, {
      id: room.name,
      conversation_id: conversationId,
      initiated_by: auth.user.id,
      callee_id: null,
      call_type: callType,
      status: "ringing",
      daily_room_name: room.name,
      daily_room_url: room.url,
      is_group: true,
    });

    return res.status(200).json({
      callId: room.name,
      conversationId,
      callType,
      status: "active",
      roomName: room.name,
      roomUrl: room.url,
      token,
    });
  } catch (error) {
    return res.status(500).json({ error: error.message || "Failed to start group call" });
  }
}

export async function handleLiveStart(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const auth = await authenticateRequest(req);
  if (auth.error) return res.status(auth.error.status).json({ error: auth.error.message });

  const body = parseBody(req);
  if (!body) return res.status(400).json({ error: "Invalid JSON" });

  const title = String(body.title || "").trim().slice(0, 120);
  const mode = body.mode === "audio" ? "audio" : "video";
  const category = String(body.category || "General").trim().slice(0, 40);
  if (!title) return res.status(400).json({ error: "Title is required" });

  let roomName = `ubirt-live-${Date.now().toString(36)}`;
  let roomUrl = null;
  let token = null;

  if (isDailyConfigured()) {
    try {
      const room = await createDailyRoom({ roomName, callType: mode, maxParticipants: 50 });
      roomName = room.name;
      roomUrl = room.url;
      const displayName = await getProfileDisplayName(auth.user.id);
      token = await createDailyMeetingToken({
        roomName: room.name,
        userName: displayName,
        isOwner: true,
        callType: mode,
      });
    } catch {
      // allow room metadata creation even if Daily fails
    }
  }

  try {
    const liveRoom = await insertLiveRoom({
      hostId: auth.user.id,
      title,
      mode,
      category,
      roomName,
      roomUrl,
    });
    return res.status(200).json({ room: liveRoom, token });
  } catch (error) {
    return res.status(500).json({ error: error.message || "Failed to create live room" });
  }
}

export async function handleLiveJoin(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const auth = await authenticateRequest(req);
  if (auth.error) return res.status(auth.error.status).json({ error: auth.error.message });

  const body = parseBody(req);
  if (!body?.roomId) return res.status(400).json({ error: "roomId is required" });

  try {
    const room = await getLiveRoomById(body.roomId);
    if (!room) return res.status(404).json({ error: "Live room not found" });
    if (room.status !== "live") return res.status(409).json({ error: "Broadcast has ended" });

    let token = null;
    if (isDailyConfigured() && room.daily_room_name) {
      try {
        const displayName = await getProfileDisplayName(auth.user.id);
        token = await createDailyMeetingToken({
          roomName: room.daily_room_name,
          userName: displayName,
          isOwner: room.host_id === auth.user.id,
          callType: body.asCohost && room.mode === "video" ? "video" : "audio",
        });
      } catch {
        // non-fatal
      }
    }

    return res.status(200).json({ room, token });
  } catch (error) {
    return res.status(500).json({ error: error.message || "Failed to join live room" });
  }
}

export async function handleLiveEnd(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const auth = await authenticateRequest(req);
  if (auth.error) return res.status(auth.error.status).json({ error: auth.error.message });

  const body = parseBody(req);
  if (!body?.roomId) return res.status(400).json({ error: "roomId is required" });

  try {
    const room = await getLiveRoomById(body.roomId);
    if (!room) return res.status(404).json({ error: "Live room not found" });
    if (room.host_id !== auth.user.id) return res.status(403).json({ error: "Only the host can end this room" });

    await endLiveRoomRecord(room.id);

    if (room.daily_room_name && isDailyConfigured()) {
      await deleteDailyRoom(room.daily_room_name).catch(() => {});
    }

    return res.status(200).json({ ended: true });
  } catch (error) {
    return res.status(500).json({ error: error.message || "Failed to end live room" });
  }
}
