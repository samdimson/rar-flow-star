import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { TASK_BY_CODE, type RequiredField, REQUIRED_FIELD_LABELS } from "./workflow";
import { workflowError } from "./workflow-rpc";
import { useWorkflowNotice } from "./workflow-notices";

type Tables = Database["public"]["Tables"];

// Loose table accessor for the generic CRUD/list helpers below. Row types are
// re-applied by each caller, so type safety is preserved at the call sites.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const anyTable = (name: string) => (supabase as any).from(name);
export type LeadRow = Tables["leads"]["Row"];
export type CustomerRow = Tables["customers"]["Row"];
export type PropertyRow = Tables["properties"]["Row"];
export type ClaimRow = Tables["insurance_claims"]["Row"];
export type ProductionRow = Tables["production_jobs"]["Row"];
export type TaskRow = Tables["tasks"]["Row"];
export type ActivityRow = Tables["activities"]["Row"];
export type AppointmentRow = Tables["appointments"]["Row"];
export type DocumentRow = Tables["documents"]["Row"];
export type EstimateRow = Tables["estimates"]["Row"];
export type ContractRow = Tables["contracts"]["Row"];
export type InvoiceRow = Tables["invoices"]["Row"];
export type PaymentRow = Tables["payments"]["Row"];
export type ProfileRow = Tables["profiles"]["Row"];
export type CommissionRow = Tables["commissions"]["Row"];
export type ChangeOrderRow = Tables["change_orders"]["Row"];
export type SupplementRow = Tables["supplements"]["Row"];

export type LeadWithRelations = LeadRow & {
  customer: CustomerRow | null;
  property: PropertyRow | null;
};

const LEAD_SELECT = "*, customer:customers(*), property:properties(*)";

/* ------------------------------------------------------------------ */
/* Reads                                                               */
/* ------------------------------------------------------------------ */

export function useLeads() {
  return useQuery({
    queryKey: ["leads"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("leads")
        .select(LEAD_SELECT)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as LeadWithRelations[];
    },
  });
}

export function useLead(id: string) {
  return useQuery({
    queryKey: ["lead", id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase.from("leads").select(LEAD_SELECT).eq("id", id).maybeSingle();
      if (error) throw error;
      return data as unknown as LeadWithRelations | null;
    },
  });
}

function listHook<K extends keyof Tables>(
  table: K,
  orderColumn: string,
  ascending = false,
) {
  return function useList(filter?: { column: string; value: string | null }) {
    return useQuery({
      queryKey: [table as string, filter?.column ?? "all", filter?.value ?? "all"],
      enabled: filter ? !!filter.value : true,
      queryFn: async () => {
        let q = anyTable(table as string).select("*").order(orderColumn, { ascending });
        if (filter?.value) q = q.eq(filter.column, filter.value);
        const { data, error } = await q;
        if (error) throw error;
        return (data ?? []) as Tables[K]["Row"][];
      },
    });
  };
}

export const useActivities = listHook("activities", "occurred_at");
export const useTasks = listHook("tasks", "due_at", true);
export const useAppointments = listHook("appointments", "starts_at", true);
export const useDocuments = listHook("documents", "created_at");
export const useNotes = listHook("notes", "created_at");
export const useEstimates = listHook("estimates", "created_at");
export type ContractWithLead = ContractRow & {
  contract_type: string | null;
  customer_id: string | null;
  lead: {
    id: string;
    lead_number: string;
    task_code: string | null;
    customer: { first_name: string; last_name: string } | null;
    property: { address_line1: string; city: string | null; state: string | null } | null;
  } | null;
};

export function useContracts(filter?: { column: string; value: string | null }) {
  return useQuery({
    queryKey: ["contracts", filter?.column ?? "all", filter?.value ?? "all"],
    enabled: filter ? !!filter.value : true,
    queryFn: async () => {
      let q = anyTable("contracts").select(
        `*, lead:leads(id, lead_number, task_code,
          customer:customers(first_name, last_name),
          property:properties(address_line1, city, state))`,
      );
      if (filter?.value) q = q.eq(filter.column, filter.value);
      const { data, error } = await q.order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as ContractWithLead[];
    },
  });
}

export type InvoiceWithLead = InvoiceRow & {
  lead: {
    id: string;
    lead_number: string;
    contract_amount: number | null;
    assigned_rep_id: string | null;
    customer: { first_name: string; last_name: string; phone: string | null; email: string | null } | null;
    property: { address_line1: string; city: string | null; state: string | null; postal_code: string | null } | null;
  } | null;
};

export const useInvoices = (filter?: { column: string; value: string | null }) =>
  useQuery({
    queryKey: ["invoices", filter?.column ?? "all", filter?.value ?? "all"],
    enabled: filter ? !!filter.value : true,
    queryFn: async () => {
      let q = supabase.from("invoices").select(
        `*, lead:leads(id, lead_number, contract_amount, assigned_rep_id,
          customer:customers(first_name, last_name, phone, email),
          property:properties(address_line1, city, state, postal_code))`,
      );
      if (filter?.value) q = q.eq(filter.column, filter.value);
      const { data, error } = await q.order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as InvoiceWithLead[];
    },
  });

export const usePayments = listHook("payments", "created_at");
export const useCustomers = listHook("customers", "created_at");
export const useProperties = listHook("properties", "created_at");

export type DocumentCustomer = {
  id: string;
  first_name: string;
  last_name: string;
  lead_number: string;
};

export function useDocumentCustomers() {
  return useQuery({
    queryKey: ["document-customers"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("documents")
        .select("lead_id, leads!inner(customer_id, lead_number, customers!inner(id, first_name, last_name))")
        .order("created_at", { ascending: false });
      if (error) throw error;

      const map = new Map<string, DocumentCustomer>();
      (data ?? []).forEach((row: unknown) => {
        const r = row as {
          leads?: {
            customer_id?: string;
            lead_number?: string;
            customers?: { id?: string; first_name?: string; last_name?: string } | null;
          } | null;
        };
        const lead = r.leads;
        const customer = lead?.customers;
        if (customer?.id && lead?.lead_number) {
          map.set(customer.id, {
            id: customer.id,
            first_name: customer.first_name ?? "",
            last_name: customer.last_name ?? "",
            lead_number: lead.lead_number,
          });
        }
      });
      return Array.from(map.values()).sort((a, b) => a.last_name.localeCompare(b.last_name));
    },
  });
}
export const useProductionJobs = listHook("production_jobs", "install_date", true);
export const useChangeOrders = listHook("change_orders", "created_at");
export const useCommissions = listHook("commissions", "created_at");
export const useCommissionRules = listHook("commission_rules", "created_at");
export const useStageHistory = listHook("lead_stage_history", "created_at");
export const useAuditLog = listHook("audit_log", "created_at");
export const useSupplements = listHook("supplements", "supplement_number", true);

/**
 * Keeps a single `adjuster_meeting` appointment in sync with the claim's
 * adjuster meeting date/time. Updates the existing row instead of duplicating.
 */
export async function syncAdjusterMeetingAppointment(input: {
  leadId: string;
  startsAt: string | null | undefined;
  location?: string | null;
  assignedTo?: string | null;
}) {
  if (!input.startsAt) return;
  const startsAt = new Date(
    String(input.startsAt).length <= 10 ? `${input.startsAt}T09:00:00` : String(input.startsAt),
  ).toISOString();
  const { data: auth } = await supabase.auth.getUser();
  const actor = auth.user?.id ?? null;
  const { data: existing } = await supabase
    .from("appointments")
    .select("id")
    .eq("lead_id", input.leadId)
    .eq("kind", "adjuster_meeting")
    .maybeSingle();
  const payload = {
    lead_id: input.leadId,
    kind: "adjuster_meeting" as const,
    title: "Adjuster Meeting",
    starts_at: startsAt,
    location: input.location ?? null,
  };
  if (existing) {
    await supabase.from("appointments").update(payload).eq("id", existing.id);
  } else {
    await supabase
      .from("appointments")
      .insert({ ...payload, assigned_to: input.assignedTo ?? actor, created_by: actor });
  }
}

/**
 * Keeps a single appointment identified by (lead_id, title) in sync with a
 * claim date field. Used for the Reinspection appointment.
 */
export async function syncTitledAppointment(input: {
  leadId: string;
  title: string;
  kind: Database["public"]["Enums"]["appointment_kind"];
  startsAt: string | null | undefined;
  location?: string | null;
  assignedTo?: string | null;
}) {
  if (!input.startsAt) return;
  const startsAt = new Date(
    String(input.startsAt).length <= 10 ? `${input.startsAt}T09:00:00` : String(input.startsAt),
  ).toISOString();
  const { data: auth } = await supabase.auth.getUser();
  const actor = auth.user?.id ?? null;
  const { data: existing } = await supabase
    .from("appointments")
    .select("id")
    .eq("lead_id", input.leadId)
    .eq("title", input.title)
    .maybeSingle();
  const payload = {
    lead_id: input.leadId,
    kind: input.kind,
    title: input.title,
    starts_at: startsAt,
    location: input.location ?? null,
  };
  if (existing) {
    await supabase.from("appointments").update(payload).eq("id", existing.id);
  } else {
    await supabase
      .from("appointments")
      .insert({ ...payload, assigned_to: input.assignedTo ?? actor, created_by: actor });
  }
}

export function useClaim(leadId: string | null) {
  return useQuery({
    queryKey: ["insurance_claims", leadId],
    enabled: !!leadId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("insurance_claims")
        .select("*")
        .eq("lead_id", leadId ?? "")
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

export function useClaims() {
  return useQuery({
    queryKey: ["insurance_claims", "all"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("insurance_claims")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useProductionJob(leadId: string | null) {
  return useQuery({
    queryKey: ["production_jobs", leadId],
    enabled: !!leadId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("production_jobs")
        .select("*")
        .eq("lead_id", leadId ?? "")
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

export function useProfiles() {
  return useQuery({
    queryKey: ["profiles"],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("*").order("full_name");
      if (error) throw error;
      return data ?? [];
    },
  });
}

export type DashboardStats = {
  total_leads: number;
  new_leads_30d: number;
  contacted_30d: number;
  won_count: number;
  total_contract_value: number;
  task_counts: Record<string, number>;
  stage_counts: { stage_id: number; count: number; value: number }[];
  rep_performance: {
    id: string;
    name: string;
    leads: number;
    inspections: number;
    sold: number;
    won: number;
    revenue: number;
  }[];
  invoiced_total: number;
  collected_total: number;
};

/**
 * Company-wide dashboard aggregates. Runs through a SECURITY DEFINER function so
 * every role — including rep-scoped sales reps — sees the same company numbers.
 */
export function useDashboardStats() {
  return useQuery({
    queryKey: ["dashboard-stats"],
    queryFn: async (): Promise<DashboardStats> => {
      const { data, error } = await supabase.rpc("get_dashboard_stats");
      if (error) throw error;
      return data as unknown as DashboardStats;
    },
  });
}



export function useAllRoles() {
  return useQuery({
    queryKey: ["user_roles"],
    queryFn: async () => {
      const { data, error } = await supabase.from("user_roles").select("*");
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useSettings() {
  return useQuery({
    queryKey: ["app_settings"],
    queryFn: async () => {
      const { data, error } = await supabase.from("app_settings").select("*");
      if (error) throw error;
      return data ?? [];
    },
  });
}

/* ------------------------------------------------------------------ */
/* Audit + activity helpers                                            */
/* ------------------------------------------------------------------ */

export async function logAudit(input: {
  entity: string;
  entityId?: string | null;
  action: string;
  summary?: string;
  before?: unknown;
  after?: unknown;
}) {
  const { error } = await supabase.rpc("log_audit", {
    p_entity: input.entity,
    p_entity_id: (input.entityId ?? null) as never,
    p_action: input.action,
    ...(input.summary ? { p_summary: input.summary } : {}),
    p_before: (input.before ?? null) as never,
    p_after: (input.after ?? null) as never,
  });
  if (error) throw workflowError(error);
}

export async function logActivity(input: {
  leadId: string;
  type: Database["public"]["Enums"]["activity_type"];
  subject: string;
  body?: string | null;
}) {
  const { error } = await supabase.rpc("log_activity", {
    p_lead_id: input.leadId,
    p_type: input.type,
    p_subject: input.subject,
    ...(input.body ? { p_body: input.body } : {}),
  });
  if (error) throw workflowError(error);
}

/* ------------------------------------------------------------------ */
/* Workflow engine                                                     */
/* ------------------------------------------------------------------ */

export type AdvanceInput = {
  lead: LeadRow;
  toTaskCode: string;
  reason?: string | undefined;
  isOverride?: boolean | undefined;
};

export function missingRequirements(
  lead: Pick<
    LeadRow,
    | "inspection_date"
    | "contract_signed_at"
    | "contract_amount"
    | "production_manager_id"
    | "install_date"
  >,
  claim:
    | (Pick<ClaimRow, "carrier" | "claim_number" | "adjuster_meeting_at" | "rcv_amount"> & {
        scope_document_id?: string | null;
      })
    | null
    | undefined,
  toTaskCode: string,
  fromTaskCode?: string | null,
  hasCompleteInspectionReport = false,
): RequiredField[] {
  const task = TASK_BY_CODE[toTaskCode];
  // Fields required to enter the target task, plus fields the current task must
  // capture before the lead is allowed to leave it (exit gate).
  const fromTask = fromTaskCode ? TASK_BY_CODE[fromTaskCode] : undefined;
  const exitGate = fromTask && fromTask.next.includes(toTaskCode) ? (fromTask.required ?? []) : [];
  const fields = Array.from(new Set([...(task?.required ?? []), ...exitGate]));
  if (!fields.length) return [];
  // Server-only gates (estimate, rescission, COC, invoices) are evaluated by workflow_missing_requirements.
  const present: Partial<Record<RequiredField, unknown>> = {
    inspection_date: lead.inspection_date,
    inspection_report: hasCompleteInspectionReport,
    carrier: claim?.carrier,
    claim_number: claim?.claim_number,
    adjuster_meeting_at: claim?.adjuster_meeting_at,
    rcv_amount: claim?.rcv_amount,
    scope_document: claim?.scope_document_id ?? null,
    contract_signed_at: lead.contract_signed_at,
    contract_amount: lead.contract_amount,
    production_manager_id: lead.production_manager_id,
    install_date: lead.install_date,
  };
  return fields.filter((f) => {
    if (!(f in present)) return false;
    const v = present[f];
    if (f === "rcv_amount") return !(Number(v) > 0);
    if (f === "inspection_report") return v !== true;
    return v === null || v === undefined || v === "" || v === 0;
  });
}



export function requirementLabel(field: RequiredField) {
  return REQUIRED_FIELD_LABELS[field];
}

/** Server checks are authoritative; this query also controls the dialog's actionable state. */
export function useWorkflowRequirements(leadId: string, toTaskCode: string) {
  return useQuery({
    queryKey: ["workflow-requirements", leadId, toTaskCode],
    enabled: Boolean(leadId && toTaskCode),
    staleTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("workflow_missing_requirements", {
        p_lead_id: leadId,
        p_to_code: toTaskCode,
      });
      if (error) throw workflowError(error);
      return data ?? [];
    },
  });
}

/** One database transaction owns validation, state and every workflow side effect. */
export async function applyTransition({ lead, toTaskCode, reason, isOverride }: AdvanceInput) {
  const { data, error } = await supabase.rpc("advance_lead", {
    p_lead_id: lead.id,
    p_to_code: toTaskCode,
    ...(reason ? { p_reason: reason } : {}),
    p_override: isOverride ?? false,
  });
  if (error) throw workflowError(error);
  return data as LeadRow;
}

export function useAdvanceLead() {
  const qc = useQueryClient();
  const notify = useWorkflowNotice();
  return useMutation({
    mutationFn: applyTransition,
    onSuccess: (_data, vars) => {
      const task = TASK_BY_CODE[vars.toTaskCode];
      toast.success(`Moved to ${task?.displayCode ?? task?.code} — ${task?.name}`);
      qc.invalidateQueries();
      void notify(vars.lead.id, vars.toTaskCode);
    },
    onError: (error: Error) => toast.error(error.message),
  });
}

/** RAR-12: cancel a job/contract from 4.1 onward; voids/claws back payouts in the database. */
export function useCancelLead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ leadId, reason }: { leadId: string; reason: string }) => {
      const { data, error } = await supabase.rpc("cancel_lead", { p_lead_id: leadId, p_reason: reason });
      if (error) throw workflowError(error);
      return data;
    },
    onSuccess: () => {
      toast.success("Job cancelled");
      qc.invalidateQueries();
    },
    onError: (error: Error) => toast.error(error.message),
  });
}

/* ------------------------------------------------------------------ */
/* Generic CRUD                                                        */
/* ------------------------------------------------------------------ */

export function useUpsert<K extends keyof Tables>(table: K, label: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (values: Record<string, unknown>) => {
      const id = values["id"];
      const write = typeof id === "string"
        ? anyTable(table as string).update(values).eq("id", id)
        : anyTable(table as string).insert(values);
      const { data, error } = await write
        .select()
        .maybeSingle();
      if (error) throw error;
      await logAudit({
        entity: table as string,
        entityId: (data as { id?: string } | null)?.id ?? null,
        action: values["id"] ? "update" : "create",
        summary: label,
        after: values,
      });
      return data;
    },
    onSuccess: () => {
      toast.success(`${label} saved`);
      qc.invalidateQueries();
    },
    onError: (error: Error) => toast.error(error.message),
  });
}

export function useDeleteRow<K extends keyof Tables>(table: K, label: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("delete_crm_record", {
        p_table: table as string,
        p_id: id,
        p_summary: label,
      });
      if (error) throw workflowError(error);
    },
    onSuccess: () => {
      toast.success(`${label} deleted`);
      qc.invalidateQueries();
    },
    onError: (error: Error) => toast.error(error.message),
  });
}

/* ------------------------------------------------------------------ */
/* Lead creation (customer + property + lead + first activity)          */
/* ------------------------------------------------------------------ */

export type NewLeadInput = {
  first_name: string;
  last_name: string;
  phone: string;
  email: string;
  address_line1: string;
  city: string;
  state: string;
  postal_code: string;
  property_type: Database["public"]["Enums"]["property_type"];
  roof_type: Database["public"]["Enums"]["roof_type"];
  roof_age: string;
  source: Database["public"]["Enums"]["lead_source"];
  assigned_rep_id: string;
  estimated_value: string;
  storm_date: string;
  carrier: string;
  policy_number: string;
  notes: string;
};

export function useCreateLead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: NewLeadInput) => {
      const { data: id, error } = await supabase.rpc("create_lead", {
        payload: input as unknown as Database["public"]["Functions"]["create_lead"]["Args"]["payload"],
      });
      if (error) throw workflowError(error);
      if (!id) throw new Error("The lead was not created.");
      const { data: lead, error: readError } = await supabase.from("leads").select("*").eq("id", id).single();
      if (readError) throw readError;
      return lead;
    },
    onSuccess: (lead) => {
      toast.success(`Lead ${lead.lead_number} created`);
      qc.invalidateQueries();
    },
    onError: (error: Error) => toast.error(error.message),
  });
}
