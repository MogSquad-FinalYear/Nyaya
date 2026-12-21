import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, configureAuth, request } from "./http";
import { makeCourtApi } from "./court/api";
import { NAV } from "../components/shell/nav";
import { hasAllPermissions, hasAnyPermission, hasPermission } from "../auth/permissions";

const response = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

afterEach(() => {
  configureAuth(null);
  vi.restoreAllMocks();
});

describe("authenticated HTTP client", () => {
  it("loads the advocate directory from the advocate users endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response(200, {
      users: [{ id: "adv-1", display_name: "Advocate One" }],
    }));
    vi.stubGlobal("fetch", fetchMock);
    configureAuth({ getAccessToken: () => "token", refresh: vi.fn(), onAuthFailure: vi.fn() });

    const result = await makeCourtApi("https://court.test").advocates();

    expect(fetchMock.mock.calls[0][0]).toBe("https://court.test/api/users?role=advocate");
    expect(result.users).toEqual([{ id: "adv-1", display_name: "Advocate One" }]);
  });

  it("injects the bearer token and includes credentials", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response(200, { ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    configureAuth({ getAccessToken: () => "access-token", refresh: vi.fn(), onAuthFailure: vi.fn() });

    await request("https://court.test", "/api/documents");

    const [, init] = fetchMock.mock.calls[0];
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer access-token");
    expect(init.credentials).toBe("include");
  });

  it("refreshes once after a 401 and retries with the new token", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response(401, { detail: "expired" }))
      .mockResolvedValueOnce(response(200, { ok: true }));
    const refresh = vi.fn().mockResolvedValue("new-token");
    let token = "old-token";
    vi.stubGlobal("fetch", fetchMock);
    configureAuth({ getAccessToken: () => token, refresh: async () => { const next = await refresh(); token = next; return next; }, onAuthFailure: vi.fn() });

    await request("https://court.test", "/api/documents");

    expect(refresh).toHaveBeenCalledTimes(1);
    expect(new Headers(fetchMock.mock.calls[1][1].headers).get("Authorization")).toBe("Bearer new-token");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not retry forbidden responses and preserves structured conflicts", async () => {
    const forbidden = vi.fn().mockResolvedValue(response(403, { detail: "forbidden" }));
    vi.stubGlobal("fetch", forbidden);
    const refresh = vi.fn();
    configureAuth({ getAccessToken: () => "token", refresh, onAuthFailure: vi.fn() });
    await expect(request("https://court.test", "/api/documents")).rejects.toMatchObject({ status: 403 });
    expect(refresh).not.toHaveBeenCalled();

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(409, { detail: { message: "conflict", code: "CASE_EXISTS" } })));
    await expect(request("https://court.test", "/api/filing")).rejects.toEqual(expect.objectContaining({
      status: 409,
      detail: { message: "conflict", code: "CASE_EXISTS" },
    } satisfies Partial<ApiError>));
  });

  it("normalizes forbidden and rate-limited responses without retrying", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response(403, { detail: "not allowed" }))
      .mockResolvedValueOnce(response(429, { detail: "slow down" }));
    vi.stubGlobal("fetch", fetchMock);
    const refresh = vi.fn();
    configureAuth({ getAccessToken: () => "token", refresh, onAuthFailure: vi.fn() });

    await expect(request("https://court.test", "/api/documents")).rejects.toMatchObject({
      status: 403,
      message: "Access denied.",
    });
    await expect(request("https://court.test", "/api/documents")).rejects.toMatchObject({
      status: 429,
      message: "Too many requests. Please try again later.",
    });
    expect(refresh).not.toHaveBeenCalled();
  });

  it("coordinates concurrent 401 responses through one refresh", async () => {
    let token = "old-token";
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response(401, { detail: "expired" }))
      .mockResolvedValueOnce(response(401, { detail: "expired" }))
      .mockResolvedValueOnce(response(200, { ok: true }))
      .mockResolvedValueOnce(response(200, { ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    const refresh = vi.fn(async () => {
      token = "new-token";
      return token;
    });
    configureAuth({ getAccessToken: () => token, refresh, onAuthFailure: vi.fn() });

    await Promise.all([
      request("https://court.test", "/api/one"),
      request("https://court.test", "/api/two"),
    ]);

    expect(refresh).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(new Headers(fetchMock.mock.calls[2][1].headers).get("Authorization")).toBe("Bearer new-token");
    expect(new Headers(fetchMock.mock.calls[3][1].headers).get("Authorization")).toBe("Bearer new-token");
  });

  it("clears auth through the failure callback when refresh fails", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response(401, { detail: "expired" }));
    vi.stubGlobal("fetch", fetchMock);
    const onAuthFailure = vi.fn();
    configureAuth({ getAccessToken: () => "token", refresh: vi.fn().mockRejectedValue(new Error("refresh failed")), onAuthFailure });

    await expect(request("https://court.test", "/api/documents")).rejects.toThrow("refresh failed");
    expect(onAuthFailure).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("never sends legacy identity headers", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response(200, { ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    configureAuth({ getAccessToken: () => "token", refresh: vi.fn(), onAuthFailure: vi.fn() });

    await request("https://court.test", "/api/documents");

    const headers = new Headers(fetchMock.mock.calls[0][1].headers);
    expect(headers.get("X-User-Id")).toBeNull();
    expect(headers.get("X-Role")).toBeNull();
    expect(headers.get("X-Jurisdiction")).toBeNull();
  });

  it("sends login credentials and does not refresh invalid credentials", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response(401, { detail: "Invalid credentials." }));
    vi.stubGlobal("fetch", fetchMock);
    const refresh = vi.fn();
    configureAuth({ getAccessToken: () => null, refresh, onAuthFailure: vi.fn() });

    await expect(request("https://court.test", "/api/auth/login", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: "alice", password: "wrong" }),
    }, { skipAuth: true })).rejects.toMatchObject({ status: 401 });

    const [, init] = fetchMock.mock.calls[0];
    expect(init.credentials).toBe("include");
    expect(JSON.parse(init.body)).toEqual({ user_id: "alice", password: "wrong" });
    expect(refresh).not.toHaveBeenCalled();
  });

  it("logs out with credentials and no bearer token", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    configureAuth({ getAccessToken: () => "token", refresh: vi.fn(), onAuthFailure: vi.fn() });

    await request("https://court.test", "/api/auth/logout", {
      method: "POST",
      credentials: "include",
    }, { skipAuth: true });

    const [, init] = fetchMock.mock.calls[0];
    expect(init.credentials).toBe("include");
    expect(new Headers(init.headers).get("Authorization")).toBeNull();
  });

  it("shows navigation from backend permissions rather than role selection", () => {
    const base = { id: "u", display_name: "User", roles: ["litigant"], jurisdictions: ["X"], active: true };
    const permissions = (values: string[]) => ({ ...base, permissions: values });
    const visible = (values: string[]) => NAV.filter((item) => item.show(permissions(values))).map((item) => item.to);

    expect(visible(["documents:read", "filing:submit"])).toEqual(["/cases", "/filing", "/documents", "/law", "/video"]);
    expect(visible(["documents:read", "scheduling:write"])).toContain("/schedule");
  });

  it("evaluates backend effective permissions for multi-role users", () => {
    const user = {
      id: "multi",
      display_name: "Multi Role",
      roles: ["litigant", "advocate"],
      jurisdictions: ["Delhi", "Mumbai"],
      permissions: ["filing:submit", "documents:read"],
      active: true,
    };
    expect(hasPermission(user, "filing:submit")).toBe(true);
    expect(hasAnyPermission(user, ["scheduling:write", "filing:submit"])).toBe(true);
    expect(hasAllPermissions(user, ["filing:submit", "documents:read"])).toBe(true);
    expect(hasAllPermissions(user, ["filing:submit", "cases:seal"])).toBe(false);
  });

  it("does not grant police or prison access from an active role label", () => {
    const police = {
      id: "police",
      display_name: "Assigned Officer",
      roles: ["police_officer"],
      jurisdictions: ["Delhi"],
      permissions: [],
      active: true,
    };
    expect(hasPermission(police, "cases:read")).toBe(false);
    expect(NAV.filter((item) => item.show(police)).map((item) => item.to)).not.toContain("/documents");
  });
});
