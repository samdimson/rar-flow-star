/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Caller authorization for server functions. Always uses the caller's JWT client
 * (context.supabase) so database role helpers see the real auth.uid(); run these
 * before any service-role (supabaseAdmin) access.
 */
export class ForbiddenError extends Error {
  status = 403;
  constructor(message = "You do not have permission to do this.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

async function check(authed: any, fn: string, args?: Record<string, unknown>) {
  const { data, error } = await authed.rpc(fn, args);
  if (error) throw new ForbiddenError();
  return data === true;
}

export async function assertCanEditLead(authed: any, leadId: string) {
  const [edit, see] = await Promise.all([
    check(authed, "can_edit"),
    check(authed, "can_see_lead", { _lead_id: leadId }),
  ]);
  if (!edit || !see) throw new ForbiddenError("You cannot change this lead.");
}

export async function assertFinance(authed: any) {
  if (!(await check(authed, "can_view_finance"))) throw new ForbiddenError("Finance access is required.");
}

export async function assertManager(authed: any) {
  if (!(await check(authed, "can_manage"))) throw new ForbiddenError("Owner or admin access is required.");
}

export async function isManager(authed: any) {
  return check(authed, "can_manage");
}

export async function assertFinanceForLead(authed: any, leadId: string) {
  await assertFinance(authed);
  if (!(await check(authed, "can_see_lead", { _lead_id: leadId }))) throw new ForbiddenError("You cannot see this lead.");
}
