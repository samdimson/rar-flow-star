/* eslint-disable @typescript-eslint/no-explicit-any */
import { assertManager } from "./authz.server";

export async function runInviteUser(
  input: { email: string; fullName: string; role: string; origin: string },
  authed: any,
) {
  await assertManager(authed);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db: any = supabaseAdmin;
  const { data, error } = await db.auth.admin.inviteUserByEmail(input.email, {
    data: { full_name: input.fullName },
    redirectTo: `${input.origin.replace(/\/$/, "")}/reset-password`,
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
