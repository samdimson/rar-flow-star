/* eslint-disable @typescript-eslint/no-explicit-any */
import { assertCanEditLead } from "./authz.server";
import { buildCocPdf, buildEmailBody, COMPANY_EMAIL, sendCocEmail, toBase64 } from "./coc.server";
import { dataUrlToBytes } from "./service-agreement.server";
import { laborLabel } from "./labor";
import { canIssueCoc, roofTypeLabel } from "./workflow";

const BUCKET = "crm-files";

const isEmail = (value: unknown): value is string =>
  typeof value === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

export async function runIssueCoc(
  input: { leadId: string; origin: string; homeownerSignature?: string | null | undefined },
  authed: any,
  userId: string | null,
) {
  await assertCanEditLead(authed, input.leadId);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db: any = supabaseAdmin;
  const leadId = input.leadId;

  const { data: lead, error: leadError } = await authed
    .from("leads")
    .select(
      "id, lead_number, task_code, contract_signed_at, assigned_rep_id, customer_id, customer:customers(*), property:properties(*)",
    )
    .eq("id", leadId)
    .single();
  if (leadError || !lead) throw new Error(leadError?.message ?? "Lead not found");

  if (!canIssueCoc(lead.task_code)) {
    throw new Error(
      "The Certificate of Completion can only be issued once production is complete (task 6.4 or later).",
    );
  }

  const [{ data: job }, { data: claim }, { data: estimate }, { data: rep }] = await Promise.all([
    db.from("production_jobs").select("*").eq("lead_id", leadId).limit(1).maybeSingle(),
    db
      .from("insurance_claims")
      .select("*")
      .eq("lead_id", leadId)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    db
      .from("estimates")
      .select("labor_type, labor_squares")
      .eq("lead_id", leadId)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    lead.assigned_rep_id
      ? db.from("profiles").select("full_name, phone, email").eq("id", lead.assigned_rep_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  // Issuing and homeowner signing are separate facts (RAR-36).
  const cocIssuedAt: string = job?.coc_issued_at ?? new Date().toISOString();
  const signed = Boolean(input.homeownerSignature);
  const cocSignedAt: string | null = signed ? new Date().toISOString().slice(0, 10) : (job?.coc_signed_at ?? null);

  let jobId: string | null = job?.id ?? null;
  if (jobId) {
    await db.from("production_jobs").update({ coc_issued_at: cocIssuedAt, coc_signed_at: cocSignedAt }).eq("id", jobId);
  } else {
    const { data: created, error } = await db
      .from("production_jobs")
      .insert({ lead_id: leadId, coc_issued_at: cocIssuedAt, coc_signed_at: cocSignedAt })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    jobId = created.id;
  }

  const property = lead.property;
  const propertyAddress = property
    ? `${property.address_line1}, ${property.city} ${property.state} ${property.postal_code}`
    : "—";
  const squares = Number(estimate?.labor_squares ?? 0);
  const scopeOfWork = estimate?.labor_type
    ? `${laborLabel(estimate.labor_type)}${squares > 0 ? ` — ${squares} squares` : ""}`
    : "Full roof replacement";

  let logoBytes: Uint8Array | null = null;
  try {
    const logoResponse = await fetch(`${input.origin.replace(/\/$/, "")}/logo.png`);
    if (logoResponse.ok) logoBytes = new Uint8Array(await logoResponse.arrayBuffer());
  } catch {
    logoBytes = null;
  }

  const pdfBytes = await buildCocPdf({
    leadNumber: lead.lead_number,
    customerFirstName: lead.customer?.first_name ?? "",
    customerLastName: lead.customer?.last_name ?? "Homeowner",
    propertyAddress,
    claimNumber: claim?.claim_number ?? null,
    roofType: property?.roof_type ? roofTypeLabel(property.roof_type) : "—",
    scopeOfWork,
    contractSignedAt: lead.contract_signed_at ?? null,
    walkthroughAt: job?.walkthrough_at ?? null,
    completedAt: job?.qc_passed_at ?? job?.install_date ?? null,
    cocSignedAt: cocIssuedAt,
    logoBytes,
  });

  const lastName = lead.customer?.last_name ?? "Homeowner";
  const cocFileName = `Certificate of Completion — ${lastName}.pdf`;
  const storagePath = `leads/${leadId}/coc.pdf`;
  const { error: uploadError } = await db.storage
    .from(BUCKET)
    .upload(storagePath, pdfBytes, { contentType: "application/pdf", upsert: true, cacheControl: "0" });
  if (uploadError) throw new Error(uploadError.message);

  const { data: existingDoc } = await db
    .from("documents")
    .select("id")
    .eq("lead_id", leadId)
    .eq("storage_path", storagePath)
    .maybeSingle();

  const nowIso = new Date().toISOString();
  if (!existingDoc) {
    await db.from("documents").insert({
      lead_id: leadId,
      customer_id: lead.customer_id ?? null,
      category: "coc",
      file_name: cocFileName,
      storage_path: storagePath,
      mime_type: "application/pdf",
      file_size: pdfBytes.length,
      caption: "Certificate of Completion",
      uploaded_by: userId,
      uploaded_at: nowIso,
    });
  } else {
    await db
      .from("documents")
      .update({ customer_id: lead.customer_id ?? null, category: "coc", file_name: cocFileName, uploaded_at: nowIso })
      .eq("id", existingDoc.id);
  }

  if (signed && input.homeownerSignature) {
    const sigPath = `leads/${leadId}/coc-homeowner-signature.png`;
    const { error: sigError } = await db.storage
      .from(BUCKET)
      .upload(sigPath, dataUrlToBytes(input.homeownerSignature), { contentType: "image/png", upsert: true, cacheControl: "0" });
    if (!sigError) {
      const { data: sigDoc } = await db.from("documents").select("id").eq("storage_path", sigPath).maybeSingle();
      if (!sigDoc) {
        await db.from("documents").insert({ lead_id: leadId, customer_id: lead.customer_id ?? null, category: "coc", file_name: `COC homeowner signature — ${lastName}.png`, storage_path: sigPath, mime_type: "image/png", caption: "Homeowner signature on Certificate of Completion", uploaded_by: userId, uploaded_at: nowIso });
      }
    }
  }

  const subject = `Certificate of Completion — ${lastName} Residence | ${lead.lead_number}`;
  const text = buildEmailBody({ propertyAddress, rep: rep ?? null });
  const pdfBase64 = toBase64(pdfBytes);

  const recipients = Array.from(
    new Set(
      [lead.customer?.email, claim?.adjuster_email, COMPANY_EMAIL]
        .filter(isEmail)
        .map((email) => email.trim().toLowerCase()),
    ),
  );

  let sent = 0;
  const failures: string[] = [];
  for (const to of recipients) {
    const result = await sendCocEmail({ to: [to], subject, text, pdfBase64, fileName: cocFileName, leadId, sentBy: userId });
    if (result.ok) {
      sent += 1;
      await db.from("activities").insert({
        lead_id: leadId,
        type: "coc_emailed",
        subject: `COC emailed to ${to}`,
        body: to,
        actor_id: userId,
      });
    } else {
      failures.push(`${to}: ${result.error ?? "send failed"}`);
    }
  }

  await db
    .from("production_jobs")
    .update({ coc_emailed_at: job?.coc_emailed_at ?? (sent > 0 ? new Date().toISOString() : null) })
    .eq("id", jobId);

  return { cocIssuedAt, cocSignedAt, storagePath, sent, recipients, failures };
}
