import { getAccessToken } from "@/lib/authToken";
import { getApiUrl } from "@/lib/apiBase";
import { getDataBackend } from "@/lib/platformConfig";

async function callApi(path, body) {
  if (getDataBackend() === "mock") {
    return {
      callId: `demo-call-${Date.now()}`,
      conversationId: body.conversationId || null,
      callType: body.callType || "audio",
      status: "active",
      roomName: `ubirt-demo-${Date.now().toString(36)}`,
      roomUrl: null,
      token: null,
      simulated: true,
    };
  }

  const token = await getAccessToken();
  if (!token) {
    throw new Error("Sign in to place calls.");
  }

  const res = await fetch(getApiUrl(`/api/calls/${path}`), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json.error || `Call request failed (${res.status})`);
  }
  return json;
}

export function startCall({ conversationId, callType = "audio" }) {
  return callApi("start", { conversationId, callType });
}

export function startGroupCall({ conversationId, callType = "audio" }) {
  return callApi("start-group", { conversationId, callType });
}

export function joinCall({ callId }) {
  return callApi("join", { callId });
}

export function endCall({ callId, status = "ended" }) {
  return callApi("end", { callId, status });
}

export function startLiveRoomApi({ title, mode = "video", category = "General" }) {
  return callApi("live-start", { title, mode, category });
}

export function joinLiveRoomApi({ roomId, asCohost = false }) {
  return callApi("live-join", { roomId, asCohost });
}

export function endLiveRoomApi({ roomId }) {
  return callApi("live-end", { roomId });
}
