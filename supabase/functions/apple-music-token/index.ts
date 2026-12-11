// Issues a short-lived Apple Music developer token (ES256 JWT) for MusicKit on the web.
// Secrets (set with `supabase secrets set`): APPLE_TEAM_ID, APPLE_MUSICKIT_KEY_ID, APPLE_MUSICKIT_PRIVATE_KEY (the .p8 contents).
// The private key never leaves this function. ALLOWED_ORIGINS limits which sites may ask for a token.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { SignJWT, importPKCS8 } from "npm:jose@5";

const allowed = (Deno.env.get("ALLOWED_ORIGINS") || "https://fitmeai.github.io,capacitor://localhost,http://localhost").split(",");
let cached: { token: string; exp: number } | null = null;
// Simple per-IP limit (per function instance): 30 requests a minute.
const hits = new Map<string, { n: number; t: number }>();
function limited(ip: string) { const now = Date.now(), h = hits.get(ip); if (!h || now - h.t > 60000) { hits.set(ip, { n: 1, t: now }); return false; } h.n++; return h.n > 30; }

Deno.serve(async (req) => {
  const origin = req.headers.get("origin") || "";
  const cors = { "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : allowed[0], "Vary": "Origin", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Content-Type": "application/json" };
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "GET") return new Response(JSON.stringify({ error: "GET only" }), { status: 405, headers: cors });
  if (limited(req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "anon")) return new Response(JSON.stringify({ error: "Too many requests" }), { status: 429, headers: cors });
  if (origin && !allowed.includes(origin)) return new Response(JSON.stringify({ error: "origin not allowed" }), { status: 403, headers: cors });
  const team = Deno.env.get("APPLE_TEAM_ID"), kid = Deno.env.get("APPLE_MUSICKIT_KEY_ID"), pem = Deno.env.get("APPLE_MUSICKIT_PRIVATE_KEY");
  if (!team || !kid || !pem) return new Response(JSON.stringify({ error: "Apple Music is not configured" }), { status: 503, headers: cors });
  const now = Math.floor(Date.now() / 1000);
  if (!cached || cached.exp - now < 3600) {
    const key = await importPKCS8(pem.replace(/\\n/g, "\n"), "ES256");
    const exp = now + 12 * 3600; // Apple allows up to 6 months; keep it short
    const jwt = new SignJWT({}).setProtectedHeader({ alg: "ES256", kid }).setIssuer(team).setIssuedAt(now).setExpirationTime(exp);
    const token = await (origin ? jwt.setSubject(origin) : jwt).sign(key);
    cached = { token, exp };
  }
  return new Response(JSON.stringify({ token: cached.token, exp: cached.exp }), { headers: { ...cors, "Cache-Control": "private, max-age=600" } });
});
