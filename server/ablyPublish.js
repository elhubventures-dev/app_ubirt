import Ably from "ably";

export function isAblyConfigured() {
  return Boolean(process.env.ABLY_API_KEY);
}

/**
 * Publish a notification event for realtime clients (Neon/Ably mode).
 */
export async function publishUserNotification(userId, payload) {
  if (!isAblyConfigured() || !userId) return;
  try {
    const rest = new Ably.Rest(process.env.ABLY_API_KEY);
    const channel = rest.channels.get(`notifications:${userId}`);
    await channel.publish("notification", payload);
  } catch (error) {
    console.warn("Ably publish notification failed:", error?.message || error);
  }
}

export async function publishChatEvent(chatId, eventName, payload) {
  if (!isAblyConfigured() || !chatId) return;
  try {
    const rest = new Ably.Rest(process.env.ABLY_API_KEY);
    const channel = rest.channels.get(`chat:${chatId}`);
    await channel.publish(eventName, payload);
  } catch (error) {
    console.warn("Ably publish chat failed:", error?.message || error);
  }
}

/**
 * Publish a real-time call signaling event to a specific user's private call channel (`calls:{userId}`).
 */
export async function publishCallEvent(userId, payload) {
  if (!isAblyConfigured() || !userId || !payload) return;
  try {
    const rest = new Ably.Rest(process.env.ABLY_API_KEY);
    const channel = rest.channels.get(`calls:${userId}`);
    await channel.publish("call_event", payload);
  } catch (error) {
    console.warn("Ably publish call event failed:", error?.message || error);
  }
}

/**
 * Fan-out a call signaling event to multiple participants (e.g. caller + callee or group members).
 */
export async function publishCallEvents(userIds, payload) {
  const uniqueIds = [...new Set((userIds || []).filter(Boolean))];
  if (!isAblyConfigured() || !uniqueIds.length) return;
  await Promise.all(uniqueIds.map((uid) => publishCallEvent(uid, payload)));
}
