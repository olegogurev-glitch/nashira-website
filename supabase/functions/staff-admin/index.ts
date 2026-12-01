// staff-admin - actions only the club admin may take on staff logins.
//   create        { full_name, email, phone?, role, password }  -> new login + staff row
//   set_password  { user_id, password }                          -> give someone a new temporary password
//   set_active    { user_id, active }                            -> switch a staff member off / on (never deleted)
// The caller must be signed in as an active admin. The service key never leaves this function.
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const ALLOWED_ORIGINS = [
  "https://olegogurev-glitch.github.io",
  "http://localhost:8765",
];

function cors(req: Request) {
  const origin = req.headers.get("Origin") ?? "";
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

Deno.serve(async (req) => {
  const headers = { ...cors(req), "Content-Type": "application/json" };
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return reply(405, { error: "method_not_allowed" });

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // who is calling?
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: who } = await db.auth.getUser(token);
  if (!who?.user) return reply(401, { error: "not_signed_in" });
  const { data: me } = await db.from("staff").select("role, active").eq("id", who.user.id).maybeSingle();
  if (!me?.active || me.role !== "admin") return reply(403, { error: "admin_only" });

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return reply(400, { error: "bad_request" }); }

  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const password = str(body.password);
  const passwordOk = password.length >= 8 && password.length <= 72;

  switch (body.action) {
    case "create": {
      const full_name = str(body.full_name), email = str(body.email).toLowerCase(), phone = str(body.phone) || null;
      const role = body.role === "admin" ? "admin" : "trainer";
      if (full_name.length < 2 || full_name.length > 80) return reply(400, { error: "bad_name" });
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return reply(400, { error: "bad_email" });
      if (phone && !/^\+?[0-9 ()-]{7,20}$/.test(phone)) return reply(400, { error: "bad_phone" });
      if (!passwordOk) return reply(400, { error: "bad_password" });

      const { data: created, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
      if (error || !created.user) {
        return reply(400, { error: /already/i.test(error?.message ?? "") ? "email_taken" : "create_failed" });
      }
      const { error: rowError } = await db.from("staff").insert({ id: created.user.id, full_name, phone, role });
      if (rowError) {
        await db.auth.admin.deleteUser(created.user.id); // undo the half-made login
        return reply(400, { error: "create_failed" });
      }
      return reply(200, { ok: true, id: created.user.id });
    }

    case "set_password": {
      const id = str(body.user_id);
      if (!passwordOk) return reply(400, { error: "bad_password" });
      const { data: row } = await db.from("staff").select("id").eq("id", id).maybeSingle();
      if (!row) return reply(404, { error: "not_found" });
      const { error } = await db.auth.admin.updateUserById(id, { password });
      return error ? reply(400, { error: "update_failed" }) : reply(200, { ok: true });
    }

    case "set_active": {
      const id = str(body.user_id), active = body.active === true;
      if (id === who.user.id && !active) return reply(400, { error: "not_yourself" });
      const { error } = await db.from("staff").update({ active }).eq("id", id);
      if (error) return reply(400, { error: /last_admin/.test(error.message) ? "last_admin" : "update_failed" });
      // a switched-off person also cannot sign in any more
      await db.auth.admin.updateUserById(id, { ban_duration: active ? "none" : "876000h" });
      return reply(200, { ok: true });
    }
  }
  return reply(400, { error: "unknown_action" });
});
