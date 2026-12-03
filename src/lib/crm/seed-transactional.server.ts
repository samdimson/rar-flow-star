/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Phase 8 transactional seeder (RAR-24). Every RAR-T lead is created with create_lead and moved
 * only with advance_lead as the calling manager; required data is filled before each step.
 * It never writes task_code/stage_id/status directly.
 */
import { seedTestInspection } from "./seed-test-data.server";
import { toCentralDate } from "./tz";

const PATH = ["1.1", "1.2", "1.3", "2.1", "2.3", "3.1", "3.2", "3.3", "3.4", "4.1", "5.1", "5.2", "5.3", "5.4", "5.5", "5.6", "6.1", "6.4", "6.5", "7.1", "7.2", "7.3", "8.1", "8.2", "8.3"];
const RETAIL_PATH = ["1.1", "1.3", "2.1", "2.3", "4.1", "5.1", "5.2", "5.3"];
/** Targets spread across the workflow so each stage has seeded examples. */
const TARGETS: { target: string; retail?: boolean }[] = [
  { target: "1.2" }, { target: "2.1" }, { target: "3.2" }, { target: "3.4" }, { target: "4.1" },
  { target: "5.2" }, { target: "5.6" }, { target: "6.5" }, { target: "7.2" }, { target: "8.1" },
  { target: "5.3", retail: true },
];

export type TransactionalSeedReport = { created: string[]; advanced: number; errors: string[]; directTaskWrites: 0 };

const daysAgo = (n: number) => toCentralDate(new Date(Date.now() - n * 86_400_000));
const tinyPdf = new TextEncoder().encode("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

async function fillBefore(authed: any, admin: any, leadId: string, next: string, me: string) {
  const ok = (r: { error: any }) => { if (r.error) throw new Error(`${next}: ${r.error.message}`); };
  switch (next) {
    case "1.3":
      ok(await authed.from("leads").update({ inspection_date: daysAgo(40) }).eq("id", leadId));
      break;
    case "2.1":
      await seedTestInspection(leadId);
      break;
    case "3.1":
      ok(await authed.from("insurance_claims").update({ carrier: "State Farm", claim_number: `QA-${leadId.slice(0, 8)}`, date_filed: daysAgo(30) }).eq("lead_id", leadId));
      break;
    case "3.2":
      ok(await authed.from("insurance_claims").update({ adjuster_meeting_at: new Date(Date.now() - 25 * 86_400_000).toISOString() }).eq("lead_id", leadId));
      break;
    case "3.4": {
      ok(await authed.from("insurance_claims").update({ rcv_amount: 24000, acv_amount: 17000, deductible: 1500, depreciation_recoverable: 5500, depreciation_non_recoverable: 0, depreciation_amount: 5500 }).eq("lead_id", leadId));
      const path = `leads/${leadId}/scope/seed-scope.pdf`;
      const up = await admin.storage.from("crm-files").upload(path, tinyPdf, { contentType: "application/pdf", upsert: true, cacheControl: "0" });
      if (up.error) throw new Error(`3.4 scope upload: ${up.error.message}`);
      ok(await authed.from("documents").insert({ lead_id: leadId, category: "insurance_scope", file_name: "Seed scope.pdf", storage_path: path, mime_type: "application/pdf", uploaded_by: me }));
      break;
    }
    case "5.1": {
      const { data: est, error } = await authed.from("estimates").insert({ lead_id: leadId, source: "internal", estimate_number: "SEED", total_amount: 9000, status: "approved", created_by: me }).select("id").single();
      if (error) throw new Error(`5.1 estimate: ${error.message}`);
      ok(await authed.from("estimate_line_items").insert([
        { estimate_id: est.id, item: "Shingles & accessories", quantity: 1, unit_price: 6000, source: "material" },
        { estimate_id: est.id, item: "Install labor", quantity: 30, unit_price: 100, source: "labor" },
      ]));
      // Backdated signature so the 3-business-day rescission window has cleared.
      ok(await authed.from("leads").update({ contract_signed_at: daysAgo(14), contract_amount: 24000 }).eq("id", leadId));
      break;
    }
    case "5.3":
      ok(await authed.from("leads").update({ production_manager_id: me }).eq("id", leadId));
      break;
    case "5.6":
      ok(await authed.from("leads").update({ install_date: daysAgo(5) }).eq("id", leadId));
      break;
    case "7.1":
      ok(await authed.from("production_jobs").update({ coc_issued_at: new Date().toISOString(), qc_passed_at: daysAgo(3) }).eq("lead_id", leadId));
      break;
    case "7.2": {
      const { data: inv } = await authed.from("invoices").select("id, amount, deductible_amount").eq("lead_id", leadId).eq("is_primary", true).maybeSingle();
      if (!inv) throw new Error("7.2: primary invoice missing");
      const dep = 5500;
      const acv = Number(inv.amount) - dep;
      ok(await authed.from("payments").insert([
        { invoice_id: inv.id, lead_id: leadId, amount: Number(inv.deductible_amount), kind: "deductible", received_at: daysAgo(2), method: "check" },
        { invoice_id: inv.id, lead_id: leadId, amount: acv, kind: "acv", received_at: daysAgo(2), method: "check" },
        { invoice_id: inv.id, lead_id: leadId, amount: dep, kind: "depreciation", received_at: daysAgo(1), method: "check" },
      ]));
      break;
    }
    default:
      break;
  }
}

export async function runTransactionalSeed(authed: any, me: string): Promise<TransactionalSeedReport> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const admin: any = supabaseAdmin;
  const report: TransactionalSeedReport = { created: [], advanced: 0, errors: [], directTaskWrites: 0 };
  const { data: last } = await authed.from("leads").select("lead_number").like("lead_number", "RAR-T%").order("lead_number", { ascending: false }).limit(1);
  let n = Number(String(last?.[0]?.lead_number ?? "RAR-T000").replace(/\D/g, "")) || 0;

  for (const spec of TARGETS) {
    n += 1;
    const number = `RAR-T${String(n).padStart(3, "0")}`;
    try {
      const { data: leadId, error } = await authed.rpc("create_lead", {
        payload: {
          first_name: "Seed",
          last_name: `Test ${number}`,
          phone: "4055550100",
          email: `seed+${number.toLowerCase()}@example.com`,
          address_line1: `${100 + n} Seed Test Ln`,
          city: "Oklahoma City",
          state: "OK",
          postal_code: "73101",
          property_type: "residential_single",
          roof_type: "asphalt_shingle",
          source: "other",
          notes: "seed:rar-t transactional seeder",
        },
      });
      if (error || !leadId) throw new Error(`create_lead: ${error?.message}`);
      await authed.from("leads").update({ lead_number: number, test_seed_tag: "seeder" }).eq("id", leadId);
      report.created.push(number);
      const path = spec.retail ? RETAIL_PATH : PATH;
      for (let i = 1; i < path.length && path[i - 1] !== spec.target; i += 1) {
        const next = path[i]!;
        await fillBefore(authed, admin, leadId as string, next, me);
        const { error: advError } = await authed.rpc("advance_lead", { p_lead_id: leadId, p_to_code: next });
        if (advError) throw new Error(`${number} → ${next}: ${advError.message} ${advError.details ?? ""}`);
        report.advanced += 1;
      }
    } catch (e) {
      report.errors.push(e instanceof Error ? e.message : String(e));
    }
  }
  return report;
}
