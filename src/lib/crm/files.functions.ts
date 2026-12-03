import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const BUCKET = "crm-files";
const TTL_SECONDS = 120;

/**
 * The only way the client opens a private file: checks the caller can see the
 * owning lead, then returns a short-lived signed URL (per-request token, so the
 * storage CDN cannot hand one user's cached response to another).
 */
export const getFileUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ storagePath: z.string().min(1).max(1024) }).parse(d))
  .handler(async ({ data, context }) => {
    setResponseHeader("Cache-Control", "no-store");
    const db = context.supabase;
    const path = data.storagePath;
    let leadId: string | null = null;
    const { data: doc } = await db.from("documents").select("lead_id").eq("storage_path", path).maybeSingle();
    leadId = doc?.lead_id ?? null;
    if (!leadId) {
      const { data: inv } = await db.from("invoices").select("lead_id").eq("storage_path", path).maybeSingle();
      leadId = inv?.lead_id ?? null;
    }
    if (!leadId) {
      const first = path.split("/")[0] === "leads" ? path.split("/")[1] : path.split("/")[0];
      if (first && /^[0-9a-f-]{36}$/i.test(first)) leadId = first;
    }
    if (!leadId) throw new Error("File not found or not accessible.");
    const { data: ok } = await db.rpc("can_see_lead", { _lead_id: leadId });
    if (ok !== true) throw new Error("File not found or not accessible.");
    const { data: signed, error } = await db.storage.from(BUCKET).createSignedUrl(path, TTL_SECONDS);
    if (error || !signed) throw new Error("File not found or not accessible.");
    return { url: signed.signedUrl };
  });
