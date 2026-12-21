import type { ReactNode } from "react";
import { useAuth } from "../lib/auth";
import { hasAllPermissions, hasAnyPermission } from "./permissions";

export function PermissionGate({
  all,
  any,
  fallback = null,
  children,
}: {
  all?: readonly string[];
  any?: readonly string[];
  fallback?: ReactNode;
  children: ReactNode;
}) {
  const { user } = useAuth();
  const allowed =
    (!all || hasAllPermissions(user, all)) &&
    (!any || hasAnyPermission(user, any));
  return <>{allowed ? children : fallback}</>;
}
