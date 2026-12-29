import { createClient } from "npm:@supabase/supabase-js@2.108.1";

const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const allowed = new Set([
  "https://warranted-two.vercel.app",
  "https://warranted-touliktalukder02-9699.vercel.app",
  "http://127.0.0.1:8765",
  "http://localhost:8765",
]);
Deno.serve(async (req) => {
  const origin = req.headers.get("origin") || "";
  if (!allowed.has(origin)) return new Response(null, { status: 403 });
  const headers = {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Cache-Control": "no-store",
    Vary: "Origin",
  };
  const respond = (data: unknown, status = 200) =>
    Response.json(data, { headers, status });
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "POST" || Number(req.headers.get("content-length")) > 3000)
    return respond({ error: "Bad request" }, 400);
  try {
    const body = await req.json();
    const action = String(body?.action || "");
    const jwt = req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
    if (!jwt) return respond({ error: "Authentication required" }, 401);
    const { data: { user }, error } = await db.auth.getUser(jwt);
    if (error || !user) return respond({ error: "Authentication required" }, 401);

    const { data: suspension, error: suspensionError } = await db
      .from("warranted_suspended_users").select("user_id")
      .eq("user_id", user.id).maybeSingle();
    if (suspensionError) return respond({ error: "Account state unavailable" }, 503);
    if (action === "account_status") return respond({ disabled: !!suspension });
    if (suspension) return respond({ error: "Account disabled" }, 403);

    const { data: membership, error: memberError } = await db
      .from("warranted_admins").select("user_id")
      .eq("user_id", user.id).maybeSingle();
    if (memberError || !membership) return respond({ error: "Administrator only" }, 403);

    if (action === "stats") {
      const { data, error: statsError } = await db.rpc("warranted_totals");
      return statsError ? respond({ error: "Statistics unavailable" }, 503) : respond(data);
    }
    if (action === "users") {
      const all = [];
      for (let page = 1; page <= 10; page++) {
        const { data, error: listError } = await db.auth.admin.listUsers({ page, perPage: 100 });
        if (listError) return respond({ error: "User list unavailable" }, 503);
        all.push(...data.users);
        if (data.users.length < 100) break;
      }
      const { data: blocked, error: blockedError } = await db
        .from("warranted_suspended_users").select("user_id");
      if (blockedError) return respond({ error: "Account state unavailable" }, 503);
      const blockedIds = new Set((blocked || []).map((u) => u.user_id));
      return respond({
        users: all.map((u) => ({
          id: u.id,
          email: u.email || "",
          created_at: u.created_at,
          confirmed: !!u.email_confirmed_at,
          disabled: blockedIds.has(u.id),
          is_self: u.id === user.id,
        })),
      });
    }
    if (action === "set_status") {
      const target = String(body.user_id || "");
      const disabled = body.disabled;
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(target) ||
        typeof disabled !== "boolean" || target === user.id)
        return respond({ error: "Invalid target" }, 400);
      const { data: targetData, error: targetError } = await db.auth.admin.getUserById(target);
      if (targetError || !targetData?.user) return respond({ error: "Unknown user" }, 404);
      const change = disabled
        ? await db.from("warranted_suspended_users").upsert({ user_id: target }, { onConflict: "user_id" })
        : await db.from("warranted_suspended_users").delete().eq("user_id", target);
      if (change.error) return respond({ error: "Status could not be changed" }, 503);
      return respond({ ok: true, disabled });
    }
    return respond({ error: "Unknown action" }, 400);
  } catch {
    return respond({ error: "Bad request" }, 400);
  }
});
