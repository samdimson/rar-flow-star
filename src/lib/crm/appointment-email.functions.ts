import { createServerFn } from "@tanstack/react-start";

import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
const COMPANY = "Rise Above Roofing Oklahoma";

export type AppointmentEmailInput = {
  appointmentId: string | null;
  leadId: string;
  attendees: string;
  includeHomeowner?: boolean | undefined;
  title: string;
  kind: string;
  startsAt: string;
  endsAt: string | null;
  location: string | null;
  notes: string | null;
  customerName: string | null;
  propertyAddress: string | null;
  rep: { full_name: string | null; phone: string | null; email: string | null } | null;
};

type Attendee = { name: string | null; email: string };

/** Parses `Name <email>` / bare-email entries separated by commas or semicolons. */
function parseAttendees(raw: string): Attendee[] {
  return raw
    .split(/[,;\n]/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((entry) => {
      const bracket = entry.match(/^(.*?)<\s*([^>]+?)\s*>$/);
      if (bracket) {
        const name = bracket[1]?.trim() ?? "";
        return { name: name || null, email: (bracket[2] ?? "").trim() };
      }
      return { name: null, email: entry };
    })
    .filter((a) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.email));
}

function formatRange(startsAt: string, endsAt: string | null) {
  const opts: Intl.DateTimeFormatOptions = {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: "America/Chicago",
  };
  const start = new Date(startsAt);
  const startText = new Intl.DateTimeFormat("en-US", opts).format(start);
  if (!endsAt) return { startText, rangeText: startText, dateText: startText };
  const endText = new Intl.DateTimeFormat("en-US", {
    timeStyle: "short",
    timeZone: "America/Chicago",
  }).format(new Date(endsAt));
  return {
    startText,
    rangeText: `${startText} – ${endText}`,
    dateText: new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "America/Chicago" }).format(start),
  };
}

function buildBody(input: AppointmentEmailInput, attendee: Attendee, rangeText: string) {
  const rep = input.rep;
  const lines = [
    `Dear ${attendee.name ?? attendee.email},`,
    "",
    `You are invited to a ${input.kind.replace(/_/g, " ")} appointment scheduled by ${rep?.full_name ?? "our team"} at ${COMPANY}.`,
    "",
    `Customer: ${input.customerName ?? "—"}`,
    `Property: ${input.propertyAddress ?? "—"}`,
    `Date & Time: ${rangeText}`,
    `Location: ${input.location ?? input.propertyAddress ?? "—"}`,
  ];
  if (input.notes) lines.push("", input.notes);
  lines.push(
    "",
    "Please feel free to contact us with any questions.",
    "",
    rep?.full_name ?? "",
    rep?.phone ?? "",
    rep?.email ?? "",
    COMPANY,
  );
  return lines.filter((l, i, arr) => !(l === "" && arr[i - 1] === "")).join("\n");
}

const stripHtml = (value: string | null) => (value ? value.replace(/<[^>]*>/g, "").slice(0, 4000) : value);

const AppointmentEmailSchema = z.object({
  appointmentId: z.string().uuid().nullable(),
  leadId: z.string().uuid(),
  attendees: z.string().max(2000).default(""),
  includeHomeowner: z.boolean().optional(),
  title: z.string().max(200),
  kind: z.string().max(60),
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }).nullable(),
  location: z.string().max(500).nullable(),
  notes: z.string().max(4000).nullable(),
  customerName: z.string().max(200).nullable(),
  propertyAddress: z.string().max(500).nullable(),
  rep: z.object({ full_name: z.string().nullable(), phone: z.string().nullable(), email: z.string().nullable() }).nullable(),
});

const MAX_RECIPIENTS = 10;

export const sendAppointmentEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => AppointmentEmailSchema.parse(data))
  .handler(async ({ data: raw, context }) => {
    const { assertCanEditLead } = await import("./authz.server");
    const { sendMail } = await import("./mail.server");
    await assertCanEditLead(context.supabase, raw.leadId);
    const data: AppointmentEmailInput = { ...raw, title: stripHtml(raw.title) ?? "Appointment", notes: stripHtml(raw.notes) };

    // Recipients: typed attendees plus, when asked, the homeowner on file (RAR-23); capped at 10.
    const attendees = parseAttendees(raw.attendees ?? "");
    if (raw.includeHomeowner) {
      const { data: lead } = await context.supabase
        .from("leads")
        .select("customer:customers(first_name, last_name, email)")
        .eq("id", raw.leadId)
        .maybeSingle();
      const customer = (lead as { customer?: { first_name?: string; last_name?: string; email?: string | null } } | null)?.customer;
      if (customer?.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) {
        attendees.unshift({ name: `${customer.first_name ?? ""} ${customer.last_name ?? ""}`.trim() || null, email: customer.email });
      }
    }
    const unique = attendees.filter((a, i, arr) => arr.findIndex((b) => b.email.toLowerCase() === a.email.toLowerCase()) === i);
    if (unique.length > MAX_RECIPIENTS) throw new Error(`At most ${MAX_RECIPIENTS} recipients per appointment email.`);
    if (unique.length === 0) return { sent: 0, failed: 0, recipients: [] as string[] };

    const { rangeText, dateText } = formatRange(data.startsAt, data.endsAt);
    const subject = `Appointment Confirmation — ${data.title} on ${dateText}`;

    let sent = 0;
    let failed = 0;
    for (const attendee of unique) {
      const text = buildBody(data, attendee, rangeText);
      const result = await sendMail({
        to: [attendee.email],
        subject,
        text,
        leadId: raw.leadId,
        kind: `appointment_${data.kind}`,
        sentBy: context.userId,
      });
      if (result.ok) sent += 1;
      else failed += 1;
      await context.supabase.from("appointment_notifications").insert({
        appointment_id: data.appointmentId,
        lead_id: data.leadId,
        recipient_email: attendee.email,
        recipient_name: attendee.name,
        subject,
        status: result.ok ? "sent" : "failed",
        error_message: result.error ?? null,
        provider_message_id: result.providerId ?? null,
        sent_at: result.ok ? new Date().toISOString() : null,
      });
    }
    return { sent, failed, recipients: unique.map((a) => a.email) };
  });
