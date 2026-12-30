// إدارة حسابات موظفي القوائم. كل عملية تتحقق من صلاحية المدير بنفسها.
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const out = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const mail = (u: string) => u + "@qawaem.example.com";
class Bad extends Error {}
async function rpc(fn: string, args: Record<string, unknown>) {
  const { data, error } = await db.rpc(fn, args);
  if (error) { if (error.message === "bad_code") throw new Bad("bad_code"); throw new Error(error.message); }
  return data;
}
function account(b: Record<string, unknown>) {
  const username = String(b.username ?? "").trim().toLowerCase(), name = String(b.name ?? "").trim(), password = String(b.password ?? "");
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) throw new Bad("bad_username");
  if (!name || name.length > 60) throw new Bad("bad_name");
  if (password.length < 8 || password.length > 72) throw new Bad("bad_password");
  return { username, name, password };
}
async function create(a: { username: string; password: string }) {
  const { data, error } = await db.auth.admin.createUser({ email: mail(a.username), password: a.password, email_confirm: true });
  if (error) { if (error.code === "email_exists") throw new Bad("taken"); if (error.code === "weak_password") throw new Bad("bad_password"); throw error; }
  return data.user.id;
}
async function withUser(a: { username: string; password: string }, fn: (id: string) => Promise<unknown>) {
  const id = await create(a);
  try { await fn(id); } catch (e) { await db.auth.admin.deleteUser(id); throw e; }
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return out({ error: "method" }, 405);
  try {
    const b = await req.json();
    if (b.action === "setup") {
      const code = String(b.code ?? "");
      if (!(await rpc("invoices_admin_check", { p_code: code }))) throw new Bad("bad_code");
      const a = account(b);
      await withUser(a, (id) => rpc("invoices_admin_setup", { p_code: code, p_user: id, p_username: a.username, p_name: a.name }));
      return out({ ok: true });
    }
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "");
    const { data } = await db.auth.getUser(token);
    if (!data?.user || (await rpc("invoices_admin_role", { p_user: data.user.id })) !== "admin") return out({ error: "admin_only" }, 403);
    if (b.action === "add") {
      const a = account(b);
      await withUser(a, (id) => rpc("invoices_admin_add", { p_user: id, p_username: a.username, p_name: a.name }));
    } else if (b.action === "active") {
      if (!(await rpc("invoices_admin_active", { p_user: String(b.id), p_active: b.active === true }))) throw new Bad("not_found");
    } else if (b.action === "password") {
      const password = String(b.password ?? "");
      if (password.length < 8 || password.length > 72) throw new Bad("bad_password");
      // حتى ما ينلمس أي حساب يخص برنامج ثاني بنفس المشروع
      if (!(await rpc("invoices_admin_isstaff", { p_user: String(b.id) }))) throw new Bad("not_found");
      const { error } = await db.auth.admin.updateUserById(String(b.id), { password });
      if (error) throw new Bad(error.code === "weak_password" ? "bad_password" : "failed");
    } else throw new Bad("bad_action");
    return out({ ok: true });
  } catch (e) {
    if (e instanceof Bad) return out({ error: e.message }, 400);
    console.error(e);
    return out({ error: "failed" }, 500);
  }
});
