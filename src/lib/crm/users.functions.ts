import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const InviteSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  fullName: z.string().trim().min(1).max(120),
  role: z.enum(["admin", "owner_manager", "sales_rep", "production_manager", "office_admin", "viewer"]),
  origin: z.string().url(),
});

/** Invite-only onboarding (RAR-08): managers invite; the role is assigned here, never at sign-up. */
export const inviteUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => InviteSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { runInviteUser } = await import("./users.server");
    return runInviteUser(data, context.supabase);
  });
