import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth" });
    return { user: data.user };
  },
  component: AuthenticatedLayout,
});

/** Invite-only access (RAR-08): signed-in users without a role wait for an admin. */
function AuthenticatedLayout() {
  const { roles, loading, user } = useAuth();
  if (!loading && user && roles.length === 0) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="max-w-md space-y-3 rounded-xl border border-border bg-card p-8 text-center shadow-sm">
          <h1 className="text-2xl font-semibold text-orange-500">Access pending</h1>
          <p className="text-sm text-muted-foreground">
            Your account ({user.email}) has no role yet. Ask an admin to assign one in Settings.
          </p>
          <Button variant="outline" onClick={() => void supabase.auth.signOut().then(() => window.location.assign("/auth"))}>
            Sign out
          </Button>
        </div>
      </main>
    );
  }
  return <Outlet />;
}
