import { getNeonSql, isNeonConfigured } from "../neon.js";
import { getAdminSupabase } from "../payment/auth.js";

/**
 * Choose Neon whenever explicitly configured (VITE_DATA_BACKEND=neon) or when
 * DATABASE_URL is present and Supabase service credentials are absent.
 */
export function useNeonCallsBackend() {
  const explicit = (process.env.VITE_DATA_BACKEND || process.env.DATA_BACKEND || "").toLowerCase();
  if (explicit === "neon") return true;
  if (explicit === "supabase") return false;
  if (isNeonConfigured() && !process.env.SUPABASE_SERVICE_ROLE_KEY) return true;
  return isNeonConfigured();
}

export async function getConversationById(conversationId) {
  if (useNeonCallsBackend()) {
    const sql = getNeonSql();
    const rows = await sql`
      select id, type from public.conversations where id = ${conversationId}::uuid limit 1
    `;
    return rows?.[0] ?? null;
  }
  const admin = getAdminSupabase();
  const { data, error } = await admin
    .from("conversations")
    .select("id, type")
    .eq("id", conversationId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function getConversationMemberIds(conversationId) {
  if (useNeonCallsBackend()) {
    const sql = getNeonSql();
    const rows = await sql`
      select user_id from public.conversation_members where conversation_id = ${conversationId}::uuid
    `;
    return (rows ?? []).map((r) => r.user_id);
  }
  const admin = getAdminSupabase();
  const { data, error } = await admin
    .from("conversation_members")
    .select("user_id")
    .eq("conversation_id", conversationId);
  if (error) throw error;
  return (data ?? []).map((r) => r.user_id);
}

export async function isBlockedUsers(userA, userB) {
  if (useNeonCallsBackend()) {
    const sql = getNeonSql();
    const rows = await sql`
      select blocker_id from public.blocked_users
      where (blocker_id = ${userA}::uuid and blocked_id = ${userB}::uuid)
         or (blocker_id = ${userB}::uuid and blocked_id = ${userA}::uuid)
      limit 1
    `;
    return (rows ?? []).length > 0;
  }
  const admin = getAdminSupabase();
  const { data, error } = await admin
    .from("blocked_users")
    .select("blocker_id")
    .or(
      `and(blocker_id.eq.${userA},blocked_id.eq.${userB}),and(blocker_id.eq.${userB},blocked_id.eq.${userA})`
    )
    .limit(1);
  if (error) throw error;
  return (data ?? []).length > 0;
}

export async function getDisplayNameById(userId) {
  if (useNeonCallsBackend()) {
    const sql = getNeonSql();
    const rows = await sql`
      select display_name, username from public.profiles where id = ${userId}::uuid limit 1
    `;
    return rows?.[0]?.display_name || rows?.[0]?.username || "UBIRT user";
  }
  const admin = getAdminSupabase();
  const { data } = await admin
    .from("profiles")
    .select("display_name, username")
    .eq("id", userId)
    .maybeSingle();
  return data?.display_name || data?.username || "UBIRT user";
}

export async function getOpenCallSessions(conversationId) {
  if (useNeonCallsBackend()) {
    const sql = getNeonSql();
    const rows = await sql`
      select * from public.call_sessions
      where conversation_id = ${conversationId}::uuid
        and status in ('ringing', 'active')
    `;
    return rows ?? [];
  }
  const admin = getAdminSupabase();
  const { data, error } = await admin
    .from("call_sessions")
    .select("*")
    .eq("conversation_id", conversationId)
    .in("status", ["ringing", "active"]);
  if (error) throw error;
  return data ?? [];
}

export async function getCallSessionById(callId) {
  if (useNeonCallsBackend()) {
    const sql = getNeonSql();
    const rows = await sql`
      select * from public.call_sessions where id = ${callId}::uuid limit 1
    `;
    return rows?.[0] ?? null;
  }
  const admin = getAdminSupabase();
  const { data, error } = await admin
    .from("call_sessions")
    .select("*")
    .eq("id", callId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function insertCallSession({
  conversationId,
  initiatedBy,
  calleeId,
  callType,
  status = "ringing",
  roomName,
  roomUrl,
}) {
  if (useNeonCallsBackend()) {
    const sql = getNeonSql();
    const rows = await sql`
      insert into public.call_sessions (
        conversation_id, initiated_by, callee_id, call_type, status, daily_room_name, daily_room_url
      )
      values (
        ${conversationId}::uuid,
        ${initiatedBy}::uuid,
        ${calleeId ? calleeId : null}::uuid,
        ${callType},
        ${status},
        ${roomName},
        ${roomUrl}
      )
      returning *
    `;
    return rows?.[0] ?? null;
  }
  const admin = getAdminSupabase();
  const { data, error } = await admin
    .from("call_sessions")
    .insert({
      conversation_id: conversationId,
      initiated_by: initiatedBy,
      callee_id: calleeId,
      call_type: callType,
      status,
      daily_room_name: roomName,
      daily_room_url: roomUrl,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function updateCallSession(callId, { status, startedAt, endedAt }) {
  if (useNeonCallsBackend()) {
    const sql = getNeonSql();
    const rows = await sql`
      update public.call_sessions
      set
        status = coalesce(${status ?? null}, status),
        started_at = coalesce(${startedAt ?? null}::timestamptz, started_at),
        ended_at = coalesce(${endedAt ?? null}::timestamptz, ended_at)
      where id = ${callId}::uuid
      returning *
    `;
    return rows?.[0] ?? null;
  }
  const admin = getAdminSupabase();
  const patch = {};
  if (status !== undefined) patch.status = status;
  if (startedAt !== undefined) patch.started_at = startedAt;
  if (endedAt !== undefined) patch.ended_at = endedAt;
  const { data, error } = await admin
    .from("call_sessions")
    .update(patch)
    .eq("id", callId)
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function insertCallLogMessage({ conversationId, senderId, body, callMeta }) {
  if (useNeonCallsBackend()) {
    const sql = getNeonSql();
    const rows = await sql`
      insert into public.messages (conversation_id, sender_id, body, is_call_log, call_meta)
      values (${conversationId}::uuid, ${senderId}::uuid, ${body}, true, ${JSON.stringify(callMeta || {})}::jsonb)
      returning *
    `;
    return rows?.[0] ?? null;
  }
  const admin = getAdminSupabase();
  const { data, error } = await admin
    .from("messages")
    .insert({
      conversation_id: conversationId,
      sender_id: senderId,
      body,
      is_call_log: true,
      call_meta: callMeta || {},
    })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function insertLiveRoom({ hostId, title, mode, category, roomName, roomUrl }) {
  if (useNeonCallsBackend()) {
    const sql = getNeonSql();
    const rows = await sql`
      insert into public.live_rooms (
        host_id, title, mode, category, status, daily_room_name, daily_room_url, viewer_count
      )
      values (
        ${hostId}::uuid, ${title}, ${mode}, ${category}, 'live', ${roomName}, ${roomUrl}, 1
      )
      returning *
    `;
    return rows?.[0] ?? null;
  }
  const admin = getAdminSupabase();
  const { data, error } = await admin
    .from("live_rooms")
    .insert({
      host_id: hostId,
      title,
      mode,
      category,
      status: "live",
      daily_room_name: roomName,
      daily_room_url: roomUrl,
      viewer_count: 1,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function getLiveRoomById(roomId) {
  if (useNeonCallsBackend()) {
    const sql = getNeonSql();
    const rows = await sql`
      select * from public.live_rooms where id = ${roomId}::uuid limit 1
    `;
    return rows?.[0] ?? null;
  }
  const admin = getAdminSupabase();
  const { data, error } = await admin
    .from("live_rooms")
    .select("*")
    .eq("id", roomId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function endLiveRoomRecord(roomId) {
  if (useNeonCallsBackend()) {
    const sql = getNeonSql();
    await sql`
      update public.live_rooms
      set status = 'ended', ended_at = now()
      where id = ${roomId}::uuid
    `;
    return true;
  }
  const admin = getAdminSupabase();
  const { error } = await admin
    .from("live_rooms")
    .update({ status: "ended", ended_at: new Date().toISOString() })
    .eq("id", roomId);
  if (error) throw error;
  return true;
}
