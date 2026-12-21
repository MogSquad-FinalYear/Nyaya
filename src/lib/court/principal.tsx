import { useMemo } from "react";
import { useAuth } from "../auth";
import type { Principal } from "./types";

export function usePrincipal() {
  const { user, activeRole, activeJurisdiction } = useAuth();
  const principal = useMemo<Principal>(() => ({
    userId: user?.id ?? "",
    role: (activeRole ?? "public") as Principal["role"],
    jurisdiction: activeJurisdiction ?? "",
  }), [user, activeRole, activeJurisdiction]);
  return { principal };
}
