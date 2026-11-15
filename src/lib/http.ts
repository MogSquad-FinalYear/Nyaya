export class ApiError extends Error {
  status: number;
  /** Parsed `detail` of the error body when it was structured (e.g. 409 conflicts). */
  detail?: unknown;
  constructor(message: string, status: number, detail?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

interface AuthController {
  getAccessToken: () => string | null;
  refresh: () => Promise<string>;
  onAuthFailure: () => void;
}

interface RequestOptions {
  skipAuth?: boolean;
  skipRefresh?: boolean;
}

let authController: AuthController | null = null;
let refreshPromise: Promise<string> | null = null;

export function configureAuth(controller: AuthController | null) {
  authController = controller;
}

export function getCurrentAccessToken() {
  return authController?.getAccessToken() ?? null;
}

async function parseError(res: Response): Promise<{ message: string; detail?: unknown }> {
  try {
    const body = await res.json();
    const d = body?.detail ?? body?.error;
    if (res.status === 403) return { message: "Access denied.", detail: d };
    if (res.status === 429) return { message: "Too many requests. Please try again later.", detail: d };
    if (typeof d === "string") return { message: d, detail: d };
    if (d && typeof d === "object" && typeof d.message === "string")
      return { message: d.message, detail: d };
    return { message: JSON.stringify(d ?? body), detail: d };
  } catch {
    if (res.status === 403) return { message: "Access denied." };
    if (res.status === 429) return { message: "Too many requests. Please try again later." };
    return { message: res.statusText || `HTTP ${res.status}` };
  }
}

export async function request<T>(
  base: string,
  path: string,
  init?: RequestInit,
  options: RequestOptions = {},
): Promise<T> {
  const headers = new Headers(init?.headers);
  const token = authController?.getAccessToken();
  if (!options.skipAuth && token) headers.set("Authorization", `Bearer ${token}`);

  const requestInit: RequestInit = {
    ...init,
    credentials: "include",
    headers,
  };

  let res: Response;
  try {
    res = await fetch(`${base}${path}`, requestInit);
  } catch (e) {
    if ((e as Error)?.name === "AbortError") throw e;
    throw new ApiError(
      `Can't reach ${base}. Check the URL in Settings and confirm the backend is running and reachable on the network.`,
      0,
    );
  }
  if (res.status === 401 && !options.skipAuth && !options.skipRefresh && authController) {
    try {
      refreshPromise ??= authController.refresh().finally(() => { refreshPromise = null; });
      await refreshPromise;
      return request(base, path, { ...init, credentials: "include" }, { ...options, skipRefresh: true });
    } catch (refreshError) {
      authController.onAuthFailure();
      throw refreshError;
    }
  }
  if (!res.ok) {
    const { message, detail } = await parseError(res);
    throw new ApiError(message, res.status, detail);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** Raw fetch (blobs) with the same unreachable / error semantics. */
export async function requestBlob(base: string, path: string, init?: RequestInit, options: RequestOptions = {}): Promise<Blob> {
  const headers = new Headers(init?.headers);
  const token = authController?.getAccessToken();
  if (!options.skipAuth && token) headers.set("Authorization", `Bearer ${token}`);
  let res: Response;
  try {
    res = await fetch(`${base}${path}`, { ...init, credentials: "include", headers });
  } catch (e) {
    if ((e as Error)?.name === "AbortError") throw e;
    throw new ApiError(`Can't reach ${base}.`, 0);
  }
  if (res.status === 401 && !options.skipAuth && !options.skipRefresh && authController) {
    try {
      refreshPromise ??= authController.refresh().finally(() => { refreshPromise = null; });
      await refreshPromise;
      return requestBlob(base, path, { ...init, credentials: "include" }, { ...options, skipRefresh: true });
    } catch (refreshError) {
      authController.onAuthFailure();
      throw refreshError;
    }
  }
  if (!res.ok) {
    const { message, detail } = await parseError(res);
    throw new ApiError(message, res.status, detail);
  }
  return res.blob();
}

export function jsonInit(body: unknown, init?: RequestInit): RequestInit {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    ...init,
  };
}
