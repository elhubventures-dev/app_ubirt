import { handleAiChat } from "../../server/ai/chatHandler.js";
import { handleAiCaptions, handleAiMetadata } from "../../server/ai/captionsHandler.js";

const ROUTES = {
  chat: handleAiChat,
  captions: handleAiCaptions,
  transcribe: handleAiCaptions,
  metadata: handleAiMetadata,
};

export default async function handler(req, res) {
  const action = Array.isArray(req.query?.action) ? req.query.action[0] : req.query?.action;
  const fn = ROUTES[action];
  if (!fn) {
    return res.status(404).json({ error: `Unknown AI action: ${action || ""}` });
  }
  return fn(req, res);
}
