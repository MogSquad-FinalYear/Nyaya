import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, configureAuth, request } from "./http";

const response = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

afterEach(() => {
  configureAuth(null);
  vi.restoreAllMocks();
});

describe("authenticated HTTP client", () => {
  it("injects the bearer token and includes credentials", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response(200, { ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    configureAuth({ getAccessToken: () => "access-token", refresh: vi.fn(), onAuthFailure: vi.fn() });

    await request("https://court.test", "/api/documents");

    const [, init] = fetchMock.mock.calls[0];
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer access-token");
    expect(init.credentials).toBe("same-origin");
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
});
