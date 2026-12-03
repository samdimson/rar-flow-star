import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { AppShell } from "@/components/app-shell";
import { SectionCard } from "@/components/crm/primitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useLeads } from "@/lib/crm/api";
import { seedTestData, seedTestInspectionReport } from "@/lib/crm/seed-test-data.functions";
import { runCrmTests } from "@/lib/crm/test-runner.functions";
import { useAuth } from "@/hooks/use-auth";
import { AccessDenied } from "@/components/crm/access-denied";

const title = "CRM Test Runner — Rise Above Roofing Oklahoma CRM";
const description =
  "Development-only automated integrity checks for workflow, commissions, relationships, finance and notifications.";

export const Route = createFileRoute("/_authenticated/dev/test-runner")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: TestRunnerPage,
});

const GROUPS: { heading: string; prefix: string }[] = [
  { heading: "Phase 1 — Transactional workflow", prefix: "T-P1" },
  { heading: "Workflow", prefix: "T-W" },
  { heading: "Commissions", prefix: "T-C" },
  { heading: "Relationship integrity", prefix: "T-R" },
  { heading: "Financial integrity", prefix: "T-F" },
  { heading: "Notifications", prefix: "T-N" },
  { heading: "Six-role harness — sales rep", prefix: "H-REP" },
  { heading: "Six-role harness — production manager", prefix: "H-PM" },
  { heading: "Six-role harness — office admin", prefix: "H-OFF" },
  { heading: "Six-role harness — owner / manager", prefix: "H-MGR" },
  { heading: "Six-role harness — admin", prefix: "H-ADM" },
  { heading: "Six-role harness — viewer", prefix: "H-VIEW" },
  { heading: "Six-role harness — platform", prefix: "H-PLAT" },
  { heading: "Harness errors", prefix: "H-CRASH" },
];

function TestRunnerPage() {
  const { canManage, loading: authLoading } = useAuth();
  const run = useServerFn(runCrmTests);
  const seed = useServerFn(seedTestData);
  const mutation = useMutation({
    mutationFn: () => run(),
    onError: (error: Error) => toast.error(error.message),
  });

  const seedMutation = useMutation({
    mutationFn: () => seed(),
    onError: (error: Error) => toast.error(error.message),
    onSuccess: (result) => {
      // eslint-disable-next-line no-console
      console.log("[CRM seed]", result);
      if (result.errors.length) {
        toast.error(`Seed finished with ${result.errors.length} error(s) — see the report below`);
      } else {
        toast.success(`Seeded ${result.created.length} lead(s) through ${result.advanced} workflow moves`);
      }
      mutation.mutate();
    },
  });

  const qc = useQueryClient();
  const { data: leads = [] } = useLeads();
  const [inspectionLeadId, setInspectionLeadId] = useState("");
  const seedInspection = useServerFn(seedTestInspectionReport);
  const inspectionMutation = useMutation({
    mutationFn: (leadId: string) => seedInspection({ data: { leadId } }),
    onError: (error: Error) => toast.error(error.message),
    onSuccess: async (result) => {
      await qc.invalidateQueries();
      toast.success(`Seeded inspection report with ${result.photos} photos`);
    },
  });



  useEffect(() => {
    if (canManage) mutation.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canManage]);

  const report = mutation.data;
  const seedReport = seedMutation.data;

  useEffect(() => {
    if (!report) return;
    // eslint-disable-next-line no-console
    console.log("[CRM test runner]", report);
    if (report.summary.failed > 0) {
      toast.error(`${report.summary.failed} check(s) failed`);
    } else {
      toast.success(`All ${report.summary.total} checks passed`);
    }
  }, [report]);

  if (!authLoading && !canManage) return <AccessDenied />;

  return (
    <AppShell
      title="CRM test runner"
      subtitle="Development-only automated checks against the live database."
      actions={
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => seedMutation.mutate()}
            disabled={seedMutation.isPending}
            title="Adds 11 new RAR-T test leads using only the workflow engine (create_lead + advance_lead)."
          >
            {seedMutation.isPending ? "Seeding…" : "Add transactional test leads"}
          </Button>
          <Button onClick={() => mutation.mutate()} disabled={mutation.isPending}>
            {mutation.isPending ? "Running…" : "Re-run all"}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
      <SectionCard title="Summary">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="border-emerald-500/40 text-emerald-600">
            {report?.summary.passed ?? 0} passed
          </Badge>
          <Badge variant="outline" className="border-destructive/40 text-destructive">
            {report?.summary.failed ?? 0} failed
          </Badge>
          <span className="text-xs text-muted-foreground">
            {report
              ? `Completed in ${(report.summary.duration_ms / 1000).toFixed(2)}s`
              : mutation.isPending
                ? "Running checks…"
                : "No results yet."}
          </span>
        </div>
      </SectionCard>

      <SectionCard title="Seed test inspection report">
        <p className="mb-3 text-sm text-muted-foreground">
          Creates one filled inspection report with 10 uploaded photos on the selected lead, satisfying the task 2.1
          gate.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={inspectionLeadId} onValueChange={setInspectionLeadId}>
            <SelectTrigger className="w-[340px]">
              <SelectValue placeholder="Select a lead" />
            </SelectTrigger>
            <SelectContent>
              {leads.filter((l) => l.lead_number.startsWith("RAR-T")).map((l) => (
                <SelectItem key={l.id} value={l.id}>
                  {l.lead_number} — {l.customer ? `${l.customer.first_name} ${l.customer.last_name}` : "No customer"}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            disabled={!inspectionLeadId || inspectionMutation.isPending}
            onClick={() => inspectionMutation.mutate(inspectionLeadId)}
          >
            {inspectionMutation.isPending ? "Seeding…" : "Seed test inspection report"}
          </Button>
        </div>
      </SectionCard>



      {seedReport ? (
        <SectionCard title="Seed report">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {(
              [
                ["Leads created", seedReport.created.length],
                ["Workflow moves (advance_lead)", seedReport.advanced],
                ["Direct task_code writes", seedReport.directTaskWrites],
              ] as [string, number][]
            ).map(([label, value]) => (
              <div key={label} className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
                <span className="text-muted-foreground">{label}</span>
                <span className="font-semibold">{value}</span>
              </div>
            ))}
          </div>
          {seedReport.created.length ? (
            <p className="mt-2 text-xs text-muted-foreground">{seedReport.created.join(", ")}</p>
          ) : null}
          {seedReport.errors.length ? (
            <ul className="mt-3 space-y-1 text-xs text-destructive">
              {seedReport.errors.map((err) => (
                <li key={err}>{err}</li>
              ))}
            </ul>
          ) : null}
        </SectionCard>
      ) : null}


      {GROUPS.map((group) => {
        const rows = (report?.results ?? []).filter((r) => r.id.startsWith(group.prefix));
        if (!rows.length) return null;
        return (
          <SectionCard key={group.prefix} title={group.heading}>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-20">Test</TableHead>
                    <TableHead className="min-w-[220px]">Description</TableHead>
                    <TableHead className="w-24">Status</TableHead>
                    <TableHead>Detail</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-mono text-xs font-semibold">{r.id}</TableCell>
                      <TableCell className="text-sm">{r.description}</TableCell>
                      <TableCell>
                        <span
                          className={
                            r.status === "PASS"
                              ? "rounded-md bg-emerald-500/15 px-2 py-1 text-xs font-semibold text-emerald-600"
                              : "rounded-md bg-destructive/15 px-2 py-1 text-xs font-semibold text-destructive"
                          }
                        >
                          {r.status}
                        </span>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{r.detail}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </SectionCard>
        );
      })}
      </div>
    </AppShell>
  );
}
