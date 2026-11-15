import { useMemo } from "react";
import { useAuth } from "../auth";
import type { Principal } from "./types";

export function usePrincipal() {
  const { user } = useAuth();
  const principal = useMemo<Principal>(() => ({
    userId: user?.id ?? "",
    role: (user?.roles[0] ?? "public") as Principal["role"],
    jurisdiction: user?.jurisdictions[0] ?? "",
  }), [user]);
  return { principal };
}
