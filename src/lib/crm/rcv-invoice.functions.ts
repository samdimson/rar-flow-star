import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const money = z.coerce.number().finite();
const text = z.string().max(2000);
const RcvInvoiceSchema = z.object({
  leadId: z.string().uuid(),
  customerId: z.string().uuid().nullable(),
  invoiceId: z.string().uuid().nullable().optional(),
  invoiceNumber: text,
  invoiceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  claimNumber: text.nullable(),
  policyNumber: text.nullable(),
  carrier: text.nullable(),
  typeOfLoss: text,
  workCompleted: text.nullable(),
  billToName: text,
  billToAddress: text,
  billToPhone: text.nullable(),
  billToEmail: text.nullable(),
  propertyAddress: text,
  scope: z.string().max(10000),
  rcv: money,
  deductible: money,
  payment1: money,
  payment2: money,
  paymentsReceived: money,
  origin: z.string().url(),
  overrideAmount: money.nullable().optional(),
  overrideReason: text.nullable().optional(),
});
export type RcvInvoiceRequest = z.infer<typeof RcvInvoiceSchema>;

const EmailRcvInvoiceSchema = z.object({
  leadId: z.string().uuid(),
  invoiceNumber: text.min(1),
  customerEmail: z.string().email(),
  propertyAddress: text,
  overrideReason: text.nullable().optional(),
});
export type EmailRcvInvoiceInput = z.infer<typeof EmailRcvInvoiceSchema>;

export const generateRcvInvoice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => RcvInvoiceSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { runGenerateRcvInvoice } = await import("./rcv-invoice-run.server");
    return runGenerateRcvInvoice(data, context.supabase, context.userId);
  });

export const emailRcvInvoice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => EmailRcvInvoiceSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { runEmailRcvInvoice } = await import("./rcv-invoice-run.server");
    return runEmailRcvInvoice(data, context.supabase, context.userId);
  });
