export interface RoutePermission {
  permissions?: readonly string[];
  anyPermissions?: readonly string[];
}

export const ROUTE_PERMISSIONS: Record<string, RoutePermission> = {
  "/filing": { permissions: ["filing:submit"] },
  "/documents": { permissions: ["documents:read"] },
  "/schedule": { permissions: ["scheduling:write"] },
};

export function getRoutePermission(path: string): RoutePermission | undefined {
  return Object.entries(ROUTE_PERMISSIONS).find(([base]) =>
    path === base || path.startsWith(`${base}/`),
  )?.[1];
}
