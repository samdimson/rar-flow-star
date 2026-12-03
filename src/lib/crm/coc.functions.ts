import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const IssueCocSchema = z.object({
  leadId: z.string().uuid(),
  origin: z.string().url(),
  homeownerSignature: z.string().startsWith("data:image/png;base64,").max(2_000_000).nullable().optional(),
});
export type IssueCocInput = z.infer<typeof IssueCocSchema>;

export const issueCoc = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => IssueCocSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { runIssueCoc } = await import("./coc-issue.server");
    return runIssueCoc(data, context.supabase, context.userId);
  });
