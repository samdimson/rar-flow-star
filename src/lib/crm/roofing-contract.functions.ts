import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const PngDataUrl = z.string().startsWith("data:image/png;base64,").max(2_000_000);
const SignRoofingContractSchema = z.object({
  leadId: z.string().uuid(),
  origin: z.string().url(),
  fields: z.record(z.string(), z.string().max(5000)),
  homeownerSignature: PngDataUrl,
  repSignature: PngDataUrl,
});

export const signRoofingContract = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => SignRoofingContractSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { runSignRoofingContract } = await import("./roofing-contract-run.server");
    type Input = Parameters<typeof runSignRoofingContract>[0];
    return runSignRoofingContract(data as unknown as Input, context.supabase, context.userId);
  });
