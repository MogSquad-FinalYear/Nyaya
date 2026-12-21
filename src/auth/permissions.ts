import type { AuthUser } from "../lib/auth";

export function hasPermission(user: AuthUser | null, permission: string): boolean {
  return !!user?.permissions.includes(permission);
}

export function hasAnyPermission(user: AuthUser | null, permissions: readonly string[]): boolean {
  return permissions.some((permission) => hasPermission(user, permission));
}

export function hasAllPermissions(user: AuthUser | null, permissions: readonly string[]): boolean {
  return permissions.every((permission) => hasPermission(user, permission));
}

export function canAccessDocument(
  user: AuthUser | null,
  document: { classification: "public" | "restricted" | "sealed" },
): boolean {
  if (!user) return false;
  if (document.classification === "public") return true;
  return hasPermission(user, "documents:read");
}
