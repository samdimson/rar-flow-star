import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

import type { SeedReport } from "./seed-test-data.server";

export type { SeedReport };

export const seedTestData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<SeedReport> => {
    const { data: allowed } = await context.supabase.rpc("can_manage");
    if (!allowed) throw new Error("Only managers and admins can seed test data.");

    throw new Error("Bulk reseeding is paused until the transactional seeder is ready. Existing test data is unchanged.");
  });

export const seedTestInspectionReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ leadId: z.string().uuid() }))
  .handler(async ({ data, context }): Promise<{ report_id: string; photos: number }> => {
    const { data: allowed } = await context.supabase.rpc("can_manage");
    if (!allowed) throw new Error("Only managers and admins can seed test data.");

    const { data: lead, error } = await context.supabase.from("leads").select("lead_number").eq("id", data.leadId).single();
    if (error || !lead?.lead_number.startsWith("RAR-T")) throw new Error("Inspection seeding is restricted to RAR-T test leads.");

    const { seedTestInspection } = await import("./seed-test-data.server");
    return seedTestInspection(data.leadId);
  });
