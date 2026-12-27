import { checkRateLimit } from "../rateLimit.js";

function parseJsonBody(req) {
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

export async function handleAiCaptions(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const rl = checkRateLimit(req, { key: "ai-captions", limit: 15, windowMs: 60_000 });
  if (!rl.allowed) return res.status(429).json({ error: "Rate limited" });

  const body = parseJsonBody(req);
  if (!body) return res.status(400).json({ error: "Invalid JSON" });

  const topic = String(body?.topic || "").trim().slice(0, 500);
  const durationSec = Math.min(Math.max(Number(body?.durationSec) || 15, 5), 180);
  const audioBase64 = typeof body?.audioBase64 === "string" ? body.audioBase64 : null;
  const audioMime = String(body?.audioMime || "audio/webm");

  const apiKey = process.env.OPENAI_API_KEY;

  // Real speech-to-text transcription via OpenAI Whisper when audio payload is provided
  if (apiKey && audioBase64 && audioBase64.length > 64) {
    try {
      const cleanBase64 = audioBase64.includes(",") ? audioBase64.split(",")[1] : audioBase64;
      const bytes = Buffer.from(cleanBase64, "base64");
      if (bytes.length > 0 && bytes.length <= 12 * 1024 * 1024) {
        const ext = audioMime.includes("mp4") ? "mp4" : audioMime.includes("wav") ? "wav" : "webm";
        const formData = new FormData();
        formData.append("file", new Blob([bytes], { type: audioMime }), `clip.${ext}`);
        formData.append("model", "whisper-1");
        formData.append("response_format", "verbose_json");

        const whisperRes = await fetch("https://api.openai.com/v1/audio/transcriptions", {
          method: "POST",
          headers: { Authorization: `Bearer ${apiKey}` },
          body: formData,
        });

        if (whisperRes.ok) {
          const whisperJson = await whisperRes.json();
          const segments = Array.isArray(whisperJson.segments) ? whisperJson.segments : [];
          const captions = segments.length
            ? segments.map((s) => ({
                start: Number(Number(s.start || 0).toFixed(2)),
                end: Number(Number(s.end || s.start + 2).toFixed(2)),
                text: String(s.text || "").trim(),
              })).filter((c) => c.text)
            : whisperJson.text
            ? [{ start: 0, end: durationSec, text: String(whisperJson.text).trim() }]
            : [];
          if (captions.length) {
            return res.status(200).json({ captions, source: "whisper" });
          }
        }
      }
    } catch {
      // fall through to topic-based generation
    }
  }

  if (!apiKey) {
    return res.status(200).json({
      source: "fallback",
      captions: [
        { start: 0, end: 3, text: topic ? `Stop scrolling: ${topic}` : "Stop scrolling — watch this!" },
        { start: 3, end: 8, text: "Here's the exact breakdown step by step." },
        { start: 8, end: Math.min(durationSec, 14), text: "Save this for later and follow for part two." },
      ],
    });
  }

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              'Return JSON {"captions":[{"start":0,"end":3,"text":"..."}]} with short punchy timed video captions spanning the duration.',
          },
          { role: "user", content: `Duration: ${durationSec}s. Topic/notes: ${topic || "Creator short video"}` },
        ],
        max_tokens: 400,
      }),
    });
    if (!response.ok) return res.status(502).json({ error: "AI caption error" });
    const data = await response.json();
    const parsed = JSON.parse(data.choices?.[0]?.message?.content || '{"captions":[]}');
    return res.status(200).json({ captions: parsed.captions ?? [], source: "llm" });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}

export async function handleAiMetadata(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const rl = checkRateLimit(req, { key: "ai-metadata", limit: 20, windowMs: 60_000 });
  if (!rl.allowed) return res.status(429).json({ error: "Rate limited" });

  const body = parseJsonBody(req);
  if (!body) return res.status(400).json({ error: "Invalid JSON" });

  const hint = String(body?.hint || body?.title || body?.filename || "").trim().slice(0, 400);
  const category = String(body?.category || "Creator").trim().slice(0, 60);
  const mediaType = body?.mediaType === "video" ? "short video" : "photo post";
  const imageBase64 = typeof body?.imageBase64 === "string" && body.imageBase64.startsWith("data:image/")
    ? body.imageBase64
    : null;

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    const cleanTopic = hint.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ").trim() || `${category} drop`;
    return res.status(200).json({
      title: `${cleanTopic.charAt(0).toUpperCase() + cleanTopic.slice(1)} ✨`,
      description: `Behind the scenes on ${cleanTopic}. Drop a comment with your favorite part and save this for inspiration! #${category.toLowerCase().replace(/\s+/g, "")} #ubirt #creator #trending`,
      hashtags: [category.toLowerCase().replace(/\s+/g, ""), "ubirt", "creator", "trending"],
      source: "fallback",
    });
  }

  try {
    const userContent = imageBase64
      ? [
          {
            type: "text",
            text: `Generate a punchy title (max 70 chars), engaging caption with 4-5 relevant hashtags, and hashtags array for this ${mediaType}. Category: ${category}. Creator hint: ${hint || "none"}.`,
          },
          { type: "image_url", image_url: { url: imageBase64, detail: "low" } },
        ]
      : `Generate a punchy title (max 70 chars), engaging caption with 4-5 relevant hashtags, and hashtags array for this ${mediaType}. Category: ${category}. Context/hint: ${hint || "creator highlight"}.`;

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              'Return strict JSON: {"title":"...","description":"...","hashtags":["tag1","tag2"]}. Do not include # in the hashtags array, do include hashtags at the end of description.',
          },
          { role: "user", content: userContent },
        ],
        max_tokens: 350,
      }),
    });

    if (!response.ok) return res.status(502).json({ error: "AI metadata generation failed" });
    const data = await response.json();
    const parsed = JSON.parse(data.choices?.[0]?.message?.content || "{}");
    return res.status(200).json({
      title: String(parsed.title || "").slice(0, 90),
      description: String(parsed.description || "").slice(0, 600),
      hashtags: Array.isArray(parsed.hashtags) ? parsed.hashtags.slice(0, 8) : [],
      source: "llm",
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}
