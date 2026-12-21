import type { ReactNode } from "react";
import { useAuth } from "../lib/auth";
import { useRouter } from "../lib/router";
import { hasAllPermissions, hasAnyPermission } from "./permissions";

export function ProtectedRoute({
  all,
  any,
  children,
}: {
  all?: readonly string[];
  any?: readonly string[];
  children: ReactNode;
}) {
  const { user } = useAuth();
  const { navigate } = useRouter();
  const allowed =
    (!all || hasAllPermissions(user, all)) &&
    (!any || hasAnyPermission(user, any));

  if (allowed) return <>{children}</>;
  return (
    <div className="bru p-8">
      <p className="text-2xl font-bold">Access not permitted</p>
      <p className="mt-1 text-sm text-ink-soft">
        This account does not have the backend-issued permission for this page.
      </p>
      <button
        className="mt-3 rounded-full border border-ink bg-ink px-4 py-1.5 text-olive-soft"
        onClick={() => navigate("/cases", { replace: true })}
      >
        Go to permitted dashboard
      </button>
    </div>
  );
}
