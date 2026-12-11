// FitMe AI coach: proxies chat to the Claude API. Needs the ANTHROPIC_API_KEY secret.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const key = Deno.env.get("ANTHROPIC_API_KEY");
    if (!key) return new Response(JSON.stringify({ error: "not configured" }), { status: 503, headers: { ...cors, "Content-Type": "application/json" } });
    const { messages } = await req.json();
    const msgs = (Array.isArray(messages) ? messages : []).slice(-14).map((m: any) => ({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content || "").slice(0, 16000) }));
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: "claude-sonnet-5-5", max_tokens: 600,
        system: "You are FitMe Coach. If the user wants today's workout changed, end your reply with a final line exactly 'ACTION: recovery', 'ACTION: lighter', 'ACTION: harder' or 'ACTION: normal'.",
        messages: msgs }),
    });
    const j = await r.json();
    let text = (j.content || []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("\n").trim();
    let action = null; const m = text.match(/\n?ACTION:\s*(recovery|lighter|harder|normal)\s*$/i);
    if (m) { action = m[1].toLowerCase(); text = text.slice(0, m.index).trim(); }
    return new Response(JSON.stringify({ text, action }), { headers: { ...cors, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: { ...cors, "Content-Type": "application/json" } });
  }
});
