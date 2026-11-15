import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { jsonInit, request, configureAuth } from "./http";
import { useSettings } from "./settings";

export interface AuthUser {
  id: string;
  display_name: string;
  roles: string[];
  permissions: string[];
  jurisdictions: string[];
  active: boolean;
}

interface LoginResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: AuthUser;
}

type MeResponse = AuthUser | { user: AuthUser };

interface AuthContextValue {
  accessToken: string | null;
  user: AuthUser | null;
  loading: boolean;
  restoring: boolean;
  login: (userId: string, password: string) => Promise<void>;
  register: (userId: string, displayName: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<string>;
  hasPermission: (permission: string) => boolean;
  hasRole: (role: string) => boolean;
}

let restorePromise: Promise<void> | null = null;
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { settings } = useSettings();
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(false);
  const [restoring, setRestoring] = useState(true);

  const refresh = useCallback(async () => {
    const response = await request<LoginResponse>(
      settings.court,
      "/api/auth/refresh",
      { method: "POST", credentials: "include" },
      { skipAuth: true },
    );
    setAccessToken(response.access_token);
    setUser(response.user);
    return response.access_token;
  }, [settings.court]);

  // Restore the session from the HttpOnly refresh cookie after a page reload (once, even under StrictMode:
  // refresh tokens rotate, so a duplicate concurrent call would look like token reuse).
  useEffect(() => {
    restorePromise ??= refresh().then(() => undefined, () => undefined);
    restorePromise.finally(() => setRestoring(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const logout = useCallback(async () => {
    try {
      await request(settings.court, "/api/auth/logout", { method: "POST", credentials: "include" }, { skipAuth: true });
    } finally {
      setAccessToken(null);
      setUser(null);
      try { localStorage.removeItem("nyaya.legalrag.conversations.v1"); } catch { /* ignore */ }
    }
  }, [settings.court]);

  const login = useCallback(async (userId: string, password: string) => {
    setLoading(true);
    try {
      const response = await request<LoginResponse>(
        settings.court,
        "/api/auth/login",
        jsonInit({ user_id: userId, password }, { credentials: "include" }),
        { skipAuth: true },
      );
      setAccessToken(response.access_token);
      const me = await request<MeResponse>(settings.court, "/api/auth/me", {
        headers: { Authorization: `Bearer ${response.access_token}` },
        credentials: "include",
      });
      setUser("user" in me ? me.user : me);
    } finally {
      setLoading(false);
    }
  }, [settings.court]);

  const register = useCallback(async (userId: string, displayName: string, password: string) => {
    setLoading(true);
    try {
      await request(
        settings.court,
        "/api/auth/register",
        jsonInit({ user_id: userId, display_name: displayName, password }, { credentials: "include" }),
        { skipAuth: true },
      );
      await login(userId, password);
    } finally {
      setLoading(false);
    }
  }, [login, settings.court]);

  useEffect(() => configureAuth({
    getAccessToken: () => accessToken,
    refresh,
    onAuthFailure: () => {
      setAccessToken(null);
      setUser(null);
    },
  }), [accessToken, refresh]);

  const value = useMemo<AuthContextValue>(() => ({
    accessToken,
    user,
    loading,
    restoring,
    login,
    register,
    logout,
    refresh,
    hasPermission: (permission) => !!user?.permissions.includes(permission),
    hasRole: (role) => !!user?.roles.includes(role),
  }), [accessToken, user, loading, restoring, login, register, logout, refresh]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
