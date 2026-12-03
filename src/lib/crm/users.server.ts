/* eslint-disable @typescript-eslint/no-explicit-any */
import { assertManager, ForbiddenError } from "./authz.server";

export async function runInviteUser(
  input: { email: string; fullName: string; role: string; origin: string },
  authed: any,
) {
  await assertManager(authed);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db: any = supabaseAdmin;
  const site = await resolveSiteUrl(db, input.origin);
  const { data, error } = await db.auth.admin.inviteUserByEmail(input.email, {
    data: { full_name: input.fullName },
    redirectTo: `${site}/reset-password`,
  });
  if (error || !data?.user) throw new Error(error?.message ?? "Could not send the invitation");
  const userId = data.user.id as string;
  await db.from("profiles").upsert({ id: userId, email: input.email, full_name: input.fullName }, { onConflict: "id" });
  const { error: roleError } = await db.from("user_roles").insert({ user_id: userId, role: input.role });
  if (roleError && !String(roleError.message).includes("duplicate")) throw new Error(roleError.message);
  await authed.rpc("log_audit", {
    p_entity: "user_roles",
    p_entity_id: userId,
    p_action: "invite",
    p_summary: `Invited ${input.email} as ${input.role}`,
  });
  return { userId };
}

/** Base URL for links in sign-in emails: app_settings "site".url when a manager set one, else the caller's origin. */
export async function resolveSiteUrl(db: any, origin: string) {
  const { data } = await db.from("app_settings").select("value").eq("key", "site").maybeSingle();
  const configured = typeof data?.value?.url === "string" ? data.value.url.trim() : "";
  return (configured || origin).replace(/\/$/, "");
}

/**
 * Admin-only: set a temporary password on an account tagged app_metadata.test_user=true.
 * Refuses every other account. The password is never logged or stored outside Auth.
 */
export async function runSetTestUserPassword(input: { userId: string; password: string }, authed: any, actorId: string) {
  const { data: isAdmin, error: roleError } = await authed.rpc("has_role", { _user_id: actorId, _role: "admin" });
  if (roleError || isAdmin !== true) throw new ForbiddenError("Admin role is required.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db: any = supabaseAdmin;
  const { data, error } = await db.auth.admin.getUserById(input.userId);
  if (error || !data?.user) throw new Error("Account not found.");
  if (data.user.app_metadata?.test_user !== true) throw new ForbiddenError("Only accounts tagged as test users can be changed here.");
  const { error: updateError } = await db.auth.admin.updateUserById(input.userId, { password: input.password });
  if (updateError) throw new Error("Could not set the password. Try a longer one.");
  await db.from("audit_log").insert({
    actor_id: actorId,
    entity: "auth_test_user",
    entity_id: input.userId,
    action: "set_temporary_password",
    summary: `Temporary password set for test user ${data.user.email ?? input.userId}`,
  });
  return { ok: true as const };
}

/** Admin-only list of test-tagged accounts (id, email) for the Settings screen. */
export async function runListTestUsers(authed: any, actorId: string) {
  const { data: isAdmin } = await authed.rpc("has_role", { _user_id: actorId, _role: "admin" });
  if (isAdmin !== true) return [];
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await (supabaseAdmin as any).auth.admin.listUsers({ page: 1, perPage: 1000 });
  return ((data?.users ?? []) as any[])
    .filter((u) => u.app_metadata?.test_user === true)
    .map((u) => ({ id: String(u.id), email: String(u.email ?? "") }))
    .sort((a, b) => a.email.localeCompare(b.email));
}
