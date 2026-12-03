/* eslint-disable @typescript-eslint/no-explicit-any */
import { assertFinanceForLead, ForbiddenError, isManager } from "./authz.server";
import { COMPANY_EMAIL, toBase64 } from "./coc.server";
import { sendMail } from "./mail.server";
import {
  buildRcvInvoicePdf,
  RCV_COMPANY,
  RCV_COMPANY_EMAIL,
  RCV_COMPANY_PHONE,
} from "./rcv-invoice.server";

const BUCKET = "crm-files";
const fileName = (invoiceNumber: string) => `RCV Invoice ${invoiceNumber}.pdf`;

export type RcvInvoiceInput = {
  leadId: string;
  customerId: string | null;
  invoiceId?: string | null | undefined;
  invoiceNumber: string;
  invoiceDate: string;
  claimNumber: string | null;
  policyNumber: string | null;
  carrier: string | null;
  typeOfLoss: string;
  workCompleted: string | null;
  billToName: string;
  billToAddress: string;
  billToPhone: string | null;
  billToEmail: string | null;
  propertyAddress: string;
  scope: string;
  rcv: number;
  deductible: number;
  payment1: number;
  payment2: number;
  paymentsReceived: number;
  origin: string;
  overrideAmount?: number | null | undefined;
  overrideReason?: string | null | undefined;
};

async function fetchLogo(origin: string): Promise<Uint8Array | null> {
  try {
    const response = await fetch(`${origin.replace(/\/$/, "")}/logo.png`);
    if (!response.ok) return null;
    return new Uint8Array(await response.arrayBuffer());
  } catch {
    return null;
  }
}

export async function runGenerateRcvInvoice(input: RcvInvoiceInput, authed: any, userId: string | null) {
  await assertFinanceForLead(authed, input.leadId);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db: any = supabaseAdmin;

  // Server-computed amount; browser totals are ignored (RAR-05/18). Overrides are manager-only and audited in SQL.
  const { data: invoice, error: invoiceError } = await authed.rpc("generate_primary_invoice", {
    p_lead_id: input.leadId,
    p_override_amount: input.overrideAmount ?? null,
    p_reason: input.overrideReason ?? null,
  });
  if (invoiceError || !invoice) throw new Error(invoiceError?.message ?? "Could not compute the invoice");
  const computed = (invoice.computed ?? {}) as Record<string, number | undefined>;
  const rcvTotal = Number(computed["rcv_total"] ?? 0);
  const deductible = Number(computed["deductible"] ?? 0);
  const recoverable = Number(computed["depreciation_recoverable"] ?? 0);
  const nonRecoverable = Number(computed["depreciation_non_recoverable"] ?? 0);
  const invoiceAmount = Number(invoice.amount ?? 0);
  const { data: paid } = await db.from("payments").select("amount").eq("invoice_id", invoice.id);
  const paymentsReceived = (paid ?? []).reduce((sum: number, row: any) => sum + Number(row.amount ?? 0), 0);

  const scope = [
    input.scope,
    `Approved supplements included: $${Number(computed["supplements_approved"] ?? 0).toFixed(2)}`,
    `Depreciation — recoverable $${recoverable.toFixed(2)}, non-recoverable $${nonRecoverable.toFixed(2)}`,
  ].filter(Boolean).join("\n");

  const pdfBytes = await buildRcvInvoicePdf({
    ...input,
    invoiceNumber: invoice.invoice_number,
    scope,
    rcv: rcvTotal,
    deductible,
    payment1: Math.max(invoiceAmount - recoverable, 0),
    payment2: Math.min(recoverable, invoiceAmount),
    paymentsReceived,
    logoBytes: await fetchLogo(input.origin),
  });

  const storagePath = `leads/${input.leadId}/invoices/${invoice.invoice_number}.pdf`;
  const { error: uploadError } = await db.storage
    .from(BUCKET)
    .upload(storagePath, pdfBytes, { contentType: "application/pdf", upsert: true, cacheControl: "0" });
  if (uploadError) throw new Error(uploadError.message);
  await db.from("invoices").update({ storage_path: storagePath, issued_at: input.invoiceDate }).eq("id", invoice.id);

  const nowIso = new Date().toISOString();
  const invoiceFileName = fileName(invoice.invoice_number);
  const { data: existingDoc } = await db
    .from("documents")
    .select("id")
    .eq("lead_id", input.leadId)
    .eq("storage_path", storagePath)
    .maybeSingle();
  const docRow = {
    lead_id: input.leadId,
    customer_id: input.customerId,
    category: "invoice",
    file_name: invoiceFileName,
    storage_path: storagePath,
    mime_type: "application/pdf",
    file_size: pdfBytes.length,
    caption: `RCV Invoice ${invoice.invoice_number}`,
    uploaded_by: userId,
    uploaded_at: nowIso,
  };
  if (existingDoc) await db.from("documents").update(docRow).eq("id", existingDoc.id);
  else await db.from("documents").insert(docRow);

  const { data: signed } = await db.storage.from(BUCKET).createSignedUrl(storagePath, 60 * 60);
  return {
    storagePath,
    invoiceId: invoice.id as string,
    invoiceNumber: invoice.invoice_number as string,
    invoiceTotal: invoiceAmount,
    balance: Number(invoice.balance ?? 0),
    downloadUrl: signed?.signedUrl ?? null,
  };
}

export async function runEmailRcvInvoice(
  input: { leadId: string; invoiceNumber: string; customerEmail: string; propertyAddress: string; overrideReason?: string | null | undefined },
  authed: any,
  userId: string | null,
) {
  await assertFinanceForLead(authed, input.leadId);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db: any = supabaseAdmin;

  const { data: lead } = await db.from("leads").select("customer:customers(email)").eq("id", input.leadId).maybeSingle();
  const onFile = String(lead?.customer?.email ?? "").trim().toLowerCase();
  const target = input.customerEmail.trim().toLowerCase();
  if (target !== onFile) {
    if (!(await isManager(authed)) || !input.overrideReason?.trim()) {
      throw new ForbiddenError("Invoices go to the homeowner email on file. A manager can send elsewhere with a reason.");
    }
    await authed.rpc("log_audit", {
      p_entity: "invoices",
      p_entity_id: input.leadId,
      p_action: "invoice_email_override",
      p_summary: `Invoice ${input.invoiceNumber} emailed to a non-homeowner address: ${input.overrideReason}`,
    });
  }

  const { data: invoice } = await db
    .from("invoices")
    .select("storage_path")
    .eq("lead_id", input.leadId)
    .eq("invoice_number", input.invoiceNumber)
    .maybeSingle();
  const storagePath = invoice?.storage_path ?? `leads/${input.leadId}/rcv-invoice.pdf`;
  const { data: file, error: downloadError } = await db.storage.from(BUCKET).download(storagePath);
  if (downloadError || !file) throw new Error("Invoice PDF not found — generate it first.");
  const pdfBase64 = toBase64(new Uint8Array(await file.arrayBuffer()));

  const text = [
    `Please find attached invoice ${input.invoiceNumber} for the roof replacement at ${input.propertyAddress}.`,
    "",
    "Payments are due upon receipt of each carrier disbursement. The policy deductible is payable directly by the homeowner.",
    "",
    `Thank you for choosing ${RCV_COMPANY}.`,
    RCV_COMPANY_PHONE,
    RCV_COMPANY_EMAIL,
  ].join("\n");

  const result = await sendMail({
    to: [input.customerEmail.trim()],
    cc: [COMPANY_EMAIL],
    subject: `Invoice ${input.invoiceNumber} — ${RCV_COMPANY}`,
    text,
    attachments: [{ filename: fileName(input.invoiceNumber), content: pdfBase64 }],
    leadId: input.leadId,
    kind: "rcv_invoice",
    sentBy: userId,
  });
  if (!result.ok) return { sent: false as const, reason: "email_send_failed" as const, error: result.error ?? null };

  await db.from("activities").insert({
    lead_id: input.leadId,
    type: "email",
    subject: `RCV Invoice emailed to ${input.customerEmail}`,
    body: input.customerEmail,
    actor_id: userId,
  });
  return { sent: true as const, to: input.customerEmail };
}
