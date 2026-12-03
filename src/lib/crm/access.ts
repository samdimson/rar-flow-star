import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";

/** Owners/admins always, plus anyone granted the "estimator" permission (RAR-40). */
export function canUseEstimators(roles: readonly string[], hasEstimatorPermission: boolean): boolean {
  return hasEstimatorPermission || roles.includes("admin") || roles.includes("owner_manager");
}

export function useEstimatorAccess() {
  const { user, roles, loading } = useAuth();
  const { data: granted = false, isLoading } = useQuery({
    queryKey: ["estimator-permission", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_permissions")
        .select("permission")
        .eq("user_id", user!.id)
        .eq("permission", "estimator")
        .maybeSingle();
      if (error) throw error;
      return !!data;
    },
  });
  return { loading: loading || (!!user && isLoading), allowed: canUseEstimators(roles, granted) };
}
