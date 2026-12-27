import { checkRateLimit } from "../rateLimit.js";

function buildSystemPrompt(creatorContext) {
  let base =
    "You are UBIRT AI, a sharp, practical creative assistant for social video creators on UBIRT. " +
    "Help with short-form hooks, scripts, captions, hashtags, monetization, and audience growth. " +
    "Be concise, structured, and actionable.";

  if (creatorContext && typeof creatorContext === "object") {
    const summaryParts = [];
    if (typeof creatorContext.followers === "number") summaryParts.push(`Followers: ${creatorContext.followers}`);
    if (typeof creatorContext.views === "number") summaryParts.push(`Total views: ${creatorContext.views}`);
    if (typeof creatorContext.engagementRate === "number") {
      summaryParts.push(`Engagement rate: ${creatorContext.engagementRate}%`);
    }
    if (Array.isArray(creatorContext.topPosts) && creatorContext.topPosts.length > 0) {
      const top = creatorContext.topPosts
        .slice(0, 3)
        .map((p) => `"${String(p.title || p.caption || "Untitled").slice(0, 60)}" (${p.views ?? 0} views, ${p.likes ?? 0} likes)`)
        .join("; ");
      summaryParts.push(`Top recent posts: ${top}`);
    }
    if (summaryParts.length > 0) {
      base += `\n\nCreator account snapshot (use this to tailor advice specifically to them): ${summaryParts.join(" | ")}.`;
    }
  }
  return base;
}

export async function handleAiChat(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const rl = checkRateLimit(req, { key: "ai-chat", limit: 30, windowMs: 60_000 });
  if (!rl.allowed) {
    return res.status(429).json({ error: "Too many AI requests. Please wait a minute." });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: "AI service not configured",
      fallback: true,
    });
  }

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: "Invalid JSON" });
    }
  }

  const prompt = String(body?.prompt ?? "").trim();
  const history = Array.isArray(body?.history) ? body.history.slice(-10) : [];
  const creatorContext = body?.creatorContext ?? null;
  const wantStream = Boolean(body?.stream);

  if (!prompt || prompt.length > 4000) {
    return res.status(400).json({ error: "Prompt is required (max 4000 chars)" });
  }

  const messages = [
    { role: "system", content: buildSystemPrompt(creatorContext) },
    ...history
      .filter((m) => m && typeof m.text === "string" && (m.role === "user" || m.role === "assistant"))
      .map((m) => ({ role: m.role, content: m.text.slice(0, 2000) })),
    { role: "user", content: prompt },
  ];

  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";

  try {
    if (wantStream) {
      const upstream = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages,
          max_tokens: 700,
          stream: true,
        }),
      });

      if (!upstream.ok || !upstream.body) {
        const detail = await upstream.text().catch(() => "");
        return res.status(502).json({ error: "Upstream AI error", detail });
      }

      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");

      const reader = upstream.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data:")) continue;
          const payload = trimmed.slice(5).trim();
          if (payload === "[DONE]") {
            res.write("data: [DONE]\n\n");
            continue;
          }
          try {
            const parsed = JSON.parse(payload);
            const delta = parsed?.choices?.[0]?.delta?.content;
            if (delta) {
              res.write(`data: ${JSON.stringify({ delta })}\n\n`);
            }
          } catch {
            // ignore malformed chunk
          }
        }
      }
      res.end();
      return;
    }

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages,
        max_tokens: 700,
      }),
    });

    if (!response.ok) {
      const detail = await response.text();
      return res.status(502).json({ error: "Upstream AI error", detail });
    }

    const json = await response.json();
    const reply = json.choices?.[0]?.message?.content?.trim() || "I could not generate a reply right now.";
    return res.status(200).json({ reply });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}
