import { createClient } from "npm:@supabase/supabase-js@2.108.1";
const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const hash = async (s: string) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    ),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
Deno.serve(async (req) => {
  const origin = req.headers.get("origin") || "";
  if (!["http://127.0.0.1:8765", "http://localhost:8765", "https://warranted-two.vercel.app"].includes(origin))
    return new Response(null, { status: 403 });
  const headers = {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers":
      "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Cache-Control": "no-store",
    Vary: "Origin",
  };
  const send = (data: unknown, status = 200) =>
    Response.json(data, { headers, status });
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "POST" || Number(req.headers.get("content-length")) > 3000)
    return send({}, 400);
  try {
    const { action, email = "", code = "", password = "" } = await req.json();
    const recipient = String(email).trim().toLowerCase();
    if (
      action !== "stats" &&
      (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient) || recipient.length > 254)
    )
      return send({}, 400);
    if (action === "join") {
      if (
        typeof password !== "string" ||
        password.length < 10 ||
        new TextEncoder().encode(password).length > 72 ||
        !/^[-a-f0-9]{36}$/.test(code)
      )
        return send({}, 400);
      const { data } = await db
        .from("warranted_invites")
        .delete()
        .eq("digest", await hash(code))
        .eq("recipient", recipient)
        .gt("expires", new Date().toISOString())
        .select("digest")
        .maybeSingle();
      if (!data) return send({}, 403);
      const { error } = await db.auth.admin.createUser({
        email: recipient,
        password,
        email_confirm: true,
      });
      return error ? send({}, 409) : send({ ok: true });
    }
    const jwt = req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
    if (!jwt) return send({}, 403);
    const {
      data: { user },
    } = await db.auth.getUser(jwt);
    if (
      !user ||
      !(
        await db
          .from("warranted_admins")
          .select("user_id")
          .eq("user_id", user.id)
          .maybeSingle()
      ).data
    )
      return send({}, 403);
    if (action === "stats") {
      const { data, error } = await db.rpc("warranted_totals");
      return error ? send({}, 503) : send(data);
    }
    if (action !== "invite" || recipient === user.email?.toLowerCase())
      return send({}, 400);
    const token = crypto.randomUUID();
    await db
      .from("warranted_invites")
      .delete()
      .lt("expires", new Date().toISOString());
    await db.from("warranted_invites").delete().eq("recipient", recipient);
    const { error } = await db
      .from("warranted_invites")
      .insert({ digest: await hash(token), recipient });
    return error ? send({}, 503) : send({ code: token });
  } catch {
    return send({}, 400);
  }
});
