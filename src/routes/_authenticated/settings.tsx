import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Settings } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { EmptyState, LoadingBlock, SectionCard } from "@/components/crm/primitives";
import { DataHealth } from "@/components/crm/data-health";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { inviteUser } from "@/lib/crm/users.functions";
import { TestAccountsCard } from "@/components/crm/test-accounts-card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { logAudit, useAllRoles, useAuditLog, useProfiles } from "@/lib/crm/api";
import { dateTime, titleCase } from "@/lib/crm/format";
import { ROLES, type AppRole } from "@/lib/crm/workflow";

const title = "Settings & Admin — Rise Above Roofing Oklahoma CRM";
const description =
  "Manage team roles and permissions, commission rules and review the full timestamped audit history.";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const { canManage, loading } = useAuth();
  const qc = useQueryClient();
  const { data: profiles = [] } = useProfiles();
  const { data: roles = [] } = useAllRoles();
  const { data: audit = [] } = useAuditLog();
  const invite = useServerFn(inviteUser);
  const [inviteForm, setInviteForm] = useState({ email: "", fullName: "", role: "sales_rep" as AppRole });
  const [inviting, setInviting] = useState(false);
  const { data: estimatorIds = [] } = useQuery({
    queryKey: ["estimator-permissions"],
    enabled: canManage,
    queryFn: async () => {
      const { data, error } = await supabase.from("user_permissions").select("user_id").eq("permission", "estimator");
      if (error) throw error;
      return data.map((row) => row.user_id);
    },
  });
  const { data: commissionSettings } = useQuery({
    queryKey: ["app-settings", "commission"],
    enabled: canManage,
    queryFn: async () => {
      const { data, error } = await supabase.from("app_settings").select("value").eq("key", "commission").maybeSingle();
      if (error) throw error;
      return (data?.value ?? {}) as { m1_flat?: number; m2_share?: number; owner_accounts_receive_payouts?: boolean };
    },
  });

  if (loading) {
    return (
      <AppShell icon={Settings} title="Settings & Admin">
        <LoadingBlock />
      </AppShell>
    );
  }

  if (!canManage) {
    return (
      <AppShell icon={Settings} title="Settings & Admin">
        <EmptyState message="Only Admins and Owners/Managers can access settings." />
      </AppShell>
    );
  }

  const setRole = async (userId: string, role: AppRole) => {
    const { error: delError } = await supabase.from("user_roles").delete().eq("user_id", userId);
    if (delError) {
      toast.error(delError.message);
      return;
    }
    const { error } = await supabase.from("user_roles").insert({ user_id: userId, role });
    if (error) {
      toast.error(error.message);
      return;
    }
    await logAudit({
      entity: "user_roles",
      entityId: userId,
      action: "update",
      summary: `Role set to ${role}`,
    });
    qc.invalidateQueries();
    toast.success("Role updated");
  };

  const toggleEstimator = async (userId: string, on: boolean) => {
    const { error } = on
      ? await supabase.from("user_permissions").insert({ user_id: userId, permission: "estimator" })
      : await supabase.from("user_permissions").delete().eq("user_id", userId).eq("permission", "estimator");
    if (error) {
      toast.error(error.message);
      return;
    }
    await logAudit({ entity: "user_permissions", entityId: userId, action: "update", summary: `Estimator permission ${on ? "granted" : "revoked"}` });
    qc.invalidateQueries({ queryKey: ["estimator-permissions"] });
  };

  const sendInvite = async () => {
    setInviting(true);
    try {
      await invite({ data: { ...inviteForm, origin: window.location.origin } });
      toast.success(`Invitation sent to ${inviteForm.email}`);
      setInviteForm({ email: "", fullName: "", role: "sales_rep" });
      qc.invalidateQueries();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not send the invitation");
    } finally {
      setInviting(false);
    }
  };

  const saveCommission = async (patch: Record<string, unknown>) => {
    const value = { ...(commissionSettings ?? {}), ...patch };
    const { error } = await supabase.from("app_settings").upsert({ key: "commission", value }, { onConflict: "key" });
    if (error) {
      toast.error(error.message);
      return;
    }
    await logAudit({ entity: "app_settings", action: "update", summary: `Commission settings: ${JSON.stringify(patch)}` });
    qc.invalidateQueries({ queryKey: ["app-settings", "commission"] });
    toast.success("Commission settings saved");
  };

  return (
    <AppShell icon={Settings} title="Settings & Admin" subtitle="Team, commission settings, data health and audit history">
      <Tabs defaultValue="team">
        <TabsList>
          <TabsTrigger value="team">Team &amp; roles</TabsTrigger>
          <TabsTrigger value="commission">Commission settings</TabsTrigger>
          <TabsTrigger value="health">Data health</TabsTrigger>
          <TabsTrigger value="audit">Audit log</TabsTrigger>
        </TabsList>

        <TabsContent value="team" className="mt-4 space-y-4">
          <SectionCard title="Role reference">
            <ul className="grid gap-2 text-sm sm:grid-cols-2">
              {ROLES.map((r) => (
                <li key={r.value}>
                  <span className="font-medium">{r.label}</span>
                  <span className="block text-xs text-muted-foreground">{r.description}</span>
                </li>
              ))}
            </ul>
          </SectionCard>

          <TestAccountsCard />

          <SectionCard title="Invite a team member">
            <div className="grid gap-3 sm:grid-cols-[1fr_1fr_14rem_auto] sm:items-end">
              <div className="space-y-1.5">
                <Label htmlFor="invite-name">Full name</Label>
                <Input id="invite-name" value={inviteForm.fullName} onChange={(e) => setInviteForm((f) => ({ ...f, fullName: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="invite-email">Email</Label>
                <Input id="invite-email" type="email" value={inviteForm.email} onChange={(e) => setInviteForm((f) => ({ ...f, email: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Role</Label>
                <Select value={inviteForm.role} onValueChange={(v) => setInviteForm((f) => ({ ...f, role: v as AppRole }))}>
                  <SelectTrigger aria-label="Invite role"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {ROLES.map((r) => (
                      <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button onClick={() => void sendInvite()} disabled={inviting || !inviteForm.email || !inviteForm.fullName}>
                {inviting ? "Sending…" : "Send invite"}
              </Button>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Accounts are invitation-only. People who sign in without a role see “Access pending” until a role is set here.
            </p>
          </SectionCard>

          <SectionCard title={`Team members (${profiles.length})`}>
            <ul className="divide-y divide-border">
              {profiles.map((p) => {
                const current = roles.find((r) => r.user_id === p.id)?.role ?? "";
                return (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{p.full_name || "Unnamed"}</p>
                      <p className="text-xs text-muted-foreground">
                        {p.email}
                        {p.job_title ? ` · ${p.job_title}` : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Switch
                        checked={estimatorIds.includes(p.id)}
                        onCheckedChange={(on) => void toggleEstimator(p.id, on)}
                        aria-label={`Estimator permission for ${p.full_name}`}
                      />
                      Estimator
                    </label>
                    <Select value={current} onValueChange={(v) => void setRole(p.id, v as AppRole)}>
                      <SelectTrigger className="w-56" aria-label={`Role for ${p.full_name}`}>
                        <SelectValue placeholder="No role" />
                      </SelectTrigger>
                      <SelectContent>
                        {ROLES.map((r) => (
                          <SelectItem key={r.value} value={r.value}>
                            {r.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    </div>
                  </li>
                );
              })}
            </ul>
          </SectionCard>
        </TabsContent>

        <TabsContent value="commission" className="mt-4 space-y-4">
          <SectionCard title="Milestone payout rules">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="m1-flat">M1 flat amount at 5.2 ($)</Label>
                <Input id="m1-flat" type="number" defaultValue={commissionSettings?.m1_flat ?? 500} key={`m1-${commissionSettings?.m1_flat}`} onBlur={(e) => void saveCommission({ m1_flat: Number(e.target.value) })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="m2-share">M2 share of commission at 4.1 (0–1)</Label>
                <Input id="m2-share" type="number" step="0.05" defaultValue={commissionSettings?.m2_share ?? 0.5} key={`m2-${commissionSettings?.m2_share}`} onBlur={(e) => void saveCommission({ m2_share: Number(e.target.value) })} />
              </div>
              <label className="flex items-center gap-2 text-sm sm:pt-6">
                <Switch
                  checked={commissionSettings?.owner_accounts_receive_payouts ?? false}
                  onCheckedChange={(on) => void saveCommission({ owner_accounts_receive_payouts: on })}
                  aria-label="Owner accounts receive payouts"
                />
                Owner accounts receive payouts
              </label>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              M1 pays after the cancellation window ends. M3 at 6.5 is the remaining commission and never goes below $0.
              Tiers count every won job. Legacy commission rules are retired and kept read-only for history.
            </p>
          </SectionCard>
        </TabsContent>

        <TabsContent value="health" className="mt-4">
          <DataHealth />
        </TabsContent>

        <TabsContent value="audit" className="mt-4">
          <SectionCard title="Audit log (most recent 200 entries)">
            {audit.length === 0 ? (
              <EmptyState message="No audit entries yet." />
            ) : (
              <ul className="divide-y divide-border">
                {audit.slice(0, 200).map((a) => (
                  <li key={a.id} className="py-2.5">
                    <p className="text-sm font-medium">
                      {titleCase(a.action)} · {a.entity}
                    </p>
                    {a.summary ? <p className="text-sm text-muted-foreground">{a.summary}</p> : null}
                    <p className="text-xs text-muted-foreground">
                      {dateTime(a.created_at)}
                      {a.actor_id
                        ? ` · ${profiles.find((p) => p.id === a.actor_id)?.full_name ?? "unknown user"}`
                        : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </TabsContent>
      </Tabs>
    </AppShell>
  );
}
