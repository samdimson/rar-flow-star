import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { sendAppointmentEmail } from "./appointment-email.functions";

/** Tasks whose arrival notifies the homeowner of an appointment (RAR-21, RAR-25). */
export const NOTICE_TASKS: Record<string, "inspection" | "adjuster_meeting" | "production"> = {
  "1.3": "inspection",
  "3.2": "adjuster_meeting",
  "5.6": "production",
  "6.2": "production",
};

/** After a successful advance, email the homeowner on file about the appointment and report the result. */
export function useWorkflowNotice() {
  const send = useServerFn(sendAppointmentEmail);
  return async (leadId: string, toTaskCode: string) => {
    const kind = NOTICE_TASKS[toTaskCode];
    if (!kind) return;
    const { data: lead } = await supabase
      .from("leads")
      .select("id, assigned_rep_id, install_date, customer:customers(first_name, last_name, email), property:properties(address_line1, city, state, postal_code)")
      .eq("id", leadId)
      .maybeSingle();
    if (!lead?.customer?.email) {
      toast.info("No homeowner email on file — appointment notice not sent.");
      return;
    }
    const { data: appointment } = await supabase
      .from("appointments")
      .select("id, title, kind, starts_at, ends_at, location, notes")
      .eq("lead_id", leadId)
      .eq("kind", kind)
      .maybeSingle();
    if (!appointment) return;
    const { data: rep } = lead.assigned_rep_id
      ? await supabase.from("profiles").select("full_name, phone, email").eq("id", lead.assigned_rep_id).maybeSingle()
      : { data: null };
    const p = lead.property;
    const address = p ? `${p.address_line1}, ${p.city} ${p.state} ${p.postal_code}` : null;
    try {
      const result = await send({
        data: {
          appointmentId: appointment.id,
          leadId,
          attendees: "",
          includeHomeowner: true,
          title: appointment.title,
          kind: appointment.kind,
          startsAt: new Date(appointment.starts_at).toISOString(),
          endsAt: appointment.ends_at ? new Date(appointment.ends_at).toISOString() : null,
          location: appointment.location ?? address,
          notes: appointment.notes,
          customerName: `${lead.customer.first_name ?? ""} ${lead.customer.last_name ?? ""}`.trim() || null,
          propertyAddress: address,
          rep: rep ?? null,
        },
      });
      if (result.sent > 0) toast.success(`Appointment notice emailed to ${result.recipients.join(", ")}`);
      else if (result.failed > 0) toast.warning("Appointment notice could not be sent — see the email log.");
    } catch (error) {
      toast.warning(error instanceof Error ? `Notice not sent: ${error.message}` : "Notice not sent");
    }
  };
}
