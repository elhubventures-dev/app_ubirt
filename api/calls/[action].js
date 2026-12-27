import { handleStartCall } from "../../server/calls/startHandler.js";
import { handleJoinCall } from "../../server/calls/joinHandler.js";
import { handleEndCall } from "../../server/calls/endHandler.js";
import {
  handleGroupCallStart,
  handleLiveStart,
  handleLiveJoin,
  handleLiveEnd,
} from "../../server/calls/groupAndLiveHandler.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const action = Array.isArray(req.query?.action) ? req.query.action[0] : req.query?.action;

  try {
    if (action === "start") return await handleStartCall(req, res);
    if (action === "join") return await handleJoinCall(req, res);
    if (action === "end") return await handleEndCall(req, res);
    if (action === "start-group") return await handleGroupCallStart(req, res);
    if (action === "live-start") return await handleLiveStart(req, res);
    if (action === "live-join") return await handleLiveJoin(req, res);
    if (action === "live-end") return await handleLiveEnd(req, res);
    return res.status(404).json({ error: "Unknown call action" });
  } catch (error) {
    console.error(`calls/${action} error:`, error);
    return res.status(500).json({ error: error.message || "Call request failed" });
  }
}
