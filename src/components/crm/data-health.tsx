import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import { LoadingBlock, SectionCard } from "@/components/crm/primitives";
import { supabase } from "@/integrations/supabase/client";

type Row = Record<string, unknown>;

const SECTIONS: { key: string; title: string; describe: (row: Row) => string; leadKey: "id" | "lead_id" }[] = [
  { key: "leads_no_rep", title: "Leads with no sales rep", describe: (r) => `${r["lead_number"]} · task ${r["task_code"]}`, leadKey: "id" },
  { key: "leads_violating_current_task", title: "Leads missing their current task's required info", describe: (r) => `${r["lead_number"]} · ${r["task_code"]} · missing ${(r["missing"] as string[]).join(", ")}`, leadKey: "id" },
  { key: "documents_missing_object", title: "Documents whose file is missing from storage", describe: (r) => `${r["file_name"]} (${r["storage_path"]})`, leadKey: "lead_id" },
  { key: "documents_outside_lead_folder", title: "Documents stored outside a lead folder", describe: (r) => `${r["file_name"]} (${r["storage_path"]})`, leadKey: "lead_id" },
  { key: "duplicate_invoices", title: "Leads with more than one RCV invoice", describe: (r) => `${r["lead_number"]} · ${r["count"]} invoices`, leadKey: "lead_id" },
  { key: "payouts_on_lost_leads", title: "Pending payouts on cancelled leads", describe: (r) => `${r["lead_number"]} · M${r["milestone"]} $${r["amount"]}`, leadKey: "lead_id" },
];

/** Read-only manager report (RAR-42). */
export function DataHealth() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["data-health"],
    queryFn: async () => {
      const { data: result, error: rpcError } = await supabase.rpc("get_data_health");
      if (rpcError) throw rpcError;
      return result as Record<string, Row[]>;
    },
  });
  if (isLoading) return <LoadingBlock />;
  if (error || !data) return <p className="text-sm text-destructive">Could not load the data health report.</p>;
  return (
    <div className="space-y-4">
      {SECTIONS.map((section) => {
        const rows = data[section.key] ?? [];
        return (
          <SectionCard key={section.key} title={`${section.title} (${rows.length})`}>
            {rows.length === 0 ? (
              <p className="text-sm text-emerald-600">None found.</p>
            ) : (
              <ul className="max-h-72 divide-y divide-border overflow-y-auto text-sm">
                {rows.map((row, index) => {
                  const leadId = row[section.leadKey] as string | undefined;
                  return (
                    <li key={`${section.key}-${index}`} className="py-1.5">
                      {leadId ? (
                        <Link to="/leads/$leadId" params={{ leadId }} className="text-sky-500 hover:underline">
                          {section.describe(row)}
                        </Link>
                      ) : (
                        section.describe(row)
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </SectionCard>
        );
      })}
    </div>
  );
}
