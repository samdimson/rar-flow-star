import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { SectionCard } from "@/components/crm/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { listTestUsers, setTestUserPassword } from "@/lib/crm/users.functions";

/** Admin-only: temporary passwords for test-tagged accounts, and the site address used in sign-in emails. */
export function TestAccountsCard() {
  const { isAdmin, canManage } = useAuth();
  const qc = useQueryClient();
  const list = useServerFn(listTestUsers);
  const setPw = useServerFn(setTestUserPassword);
  const { data: users = [] } = useQuery({ queryKey: ["test-users"], enabled: isAdmin, queryFn: () => list() });
  const [passwords, setPasswords] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const { data: site } = useQuery({
    queryKey: ["app-settings", "site"],
    enabled: canManage,
    queryFn: async () => {
      const { data } = await supabase.from("app_settings").select("value").eq("key", "site").maybeSingle();
      return ((data?.value as { url?: string } | null)?.url ?? "") as string;
    },
  });
  const [siteUrl, setSiteUrl] = useState("");
  useEffect(() => setSiteUrl(site ?? ""), [site]);

  if (!canManage) return null;

  const save = async (userId: string, email: string) => {
    const password = passwords[userId] ?? "";
    setBusy(userId);
    try {
      await setPw({ data: { userId, password } });
      toast.success(`Temporary password set for ${email}`);
      setPasswords((p) => ({ ...p, [userId]: "" }));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not set the password");
    } finally {
      setBusy(null);
    }
  };

  const saveSite = async () => {
    const url = siteUrl.trim().replace(/\/$/, "");
    if (url && !/^https:\/\/[^\s/]+$/i.test(url)) {
      toast.error("Enter an address like https://crm.example.com");
      return;
    }
    const { error } = await supabase.from("app_settings").upsert({ key: "site", value: { url } }, { onConflict: "key" });
    if (error) {
      toast.error(error.message);
      return;
    }
    qc.invalidateQueries({ queryKey: ["app-settings", "site"] });
    toast.success(url ? "Sign-in email address saved" : "Sign-in emails will use the current address");
  };

  return (
    <SectionCard title="Sign-in links & test accounts">
      <div className="space-y-1.5">
        <Label htmlFor="site-url">Site address for invitation links</Label>
        <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
          <Input id="site-url" placeholder="Leave empty to use the address you're on" value={siteUrl} onChange={(e) => setSiteUrl(e.target.value)} />
          <Button variant="outline" onClick={() => void saveSite()}>Save address</Button>
        </div>
      </div>
      {isAdmin ? (
        <div className="mt-4 space-y-2">
          <p className="text-sm font-medium">Temporary passwords (test accounts only)</p>
          {users.length === 0 ? <p className="text-sm text-muted-foreground">No test accounts found.</p> : null}
          {users.map((u) => (
            <div key={u.id} className="grid gap-2 sm:grid-cols-[16rem_1fr_auto] sm:items-center">
              <Label htmlFor={`pw-${u.id}`} className="truncate">{u.email}</Label>
              <Input
                id={`pw-${u.id}`}
                type="password"
                autoComplete="new-password"
                placeholder="At least 12 characters"
                value={passwords[u.id] ?? ""}
                onChange={(e) => setPasswords((p) => ({ ...p, [u.id]: e.target.value }))}
              />
              <Button size="sm" disabled={busy === u.id || (passwords[u.id] ?? "").length < 12} onClick={() => void save(u.id, u.email)}>
                Set password
              </Button>
            </div>
          ))}
        </div>
      ) : null}
    </SectionCard>
  );
}
