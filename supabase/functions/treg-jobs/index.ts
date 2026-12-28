import { search } from "./search.ts";

const headers = {
  "Access-Control-Allow-Origin": "https://harrydbarnes.github.io",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};

Deno.serve(async req => {
  const reply = (status: number, body: unknown = {}) => Response.json(body, { status, headers });
  if (req.method === "OPTIONS") return reply(200);
  if (req.method !== "POST") return reply(405);
  const authorization = req.headers.get("authorization");
  const owner = Deno.env.get("TREG_OWNER_ID");
  const token = Deno.env.get("TREG_TOKEN");
  if (!authorization || !owner || !token) return reply(403);
  try {
    const auth = await fetch(Deno.env.get("SUPABASE_URL") + "/auth/v1/user", {
      headers: { authorization, apikey: Deno.env.get("SUPABASE_ANON_KEY")! },
      redirect: "error", signal: AbortSignal.timeout(5000),
    });
    if (!auth.ok || (await auth.json()).id !== owner) return reply(403);
    const body = await req.json();
    if (body.check === true) return reply(200, { enabled: true });
    const q = typeof body.query === "string" ? body.query.trim() : "";
    if (q.length < 2 || q.length > 120 || /@|https?:|[\r\n]/i.test(q)) return reply(400);
    return reply(200, { jobs: await search(q, token) });
  } catch {
    return reply(503);
  }
});
