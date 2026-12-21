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
  activeRole: string | null;
  activeJurisdiction: string | null;
  loading: boolean;
  restoring: boolean;
  login: (userId: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<string>;
  setActiveRole: (role: string) => void;
  setActiveJurisdiction: (jurisdiction: string) => void;
  hasPermission: (permission: string) => boolean;
}

let restorePromise: Promise<void> | null = null;
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { settings } = useSettings();
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activeRole, setActiveRoleState] = useState<string | null>(null);
  const [activeJurisdiction, setActiveJurisdictionState] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [restoring, setRestoring] = useState(true);

  const refresh = useCallback(async () => {
    const response = await request<LoginResponse>(
      settings.court,
      "/api/auth/refresh",
      { method: "POST", credentials: "include" },
      { skipAuth: true },
    );
    const me = await request<MeResponse>(
      settings.court,
      "/api/auth/me",
      {
        headers: { Authorization: `Bearer ${response.access_token}` },
        credentials: "include",
      },
      { skipRefresh: true },
    );
    const verifiedUser = "user" in me ? me.user : me;
    setAccessToken(response.access_token);
    setUser(verifiedUser);
    setActiveRoleState((current) => current && verifiedUser.roles.includes(current) ? current : verifiedUser.roles[0] ?? null);
    setActiveJurisdictionState((current) => current && verifiedUser.jurisdictions.includes(current) ? current : verifiedUser.jurisdictions[0] ?? null);
    return response.access_token;
  }, [settings.court]);

  // Restore the session from the HttpOnly refresh cookie after a page reload (once, even under StrictMode:
  // refresh tokens rotate, so a duplicate concurrent call would look like token reuse).
  useEffect(() => {
    restorePromise ??= refresh().then(
      () => undefined,
      () => {
        setAccessToken(null);
        setUser(null);
        setActiveRoleState(null);
        setActiveJurisdictionState(null);
      },
    );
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
      const me = await request<MeResponse>(settings.court, "/api/auth/me", {
        headers: { Authorization: `Bearer ${response.access_token}` },
        credentials: "include",
      }, { skipAuth: true, skipRefresh: true });
      const verifiedUser = "user" in me ? me.user : me;
      setAccessToken(response.access_token);
      setUser(verifiedUser);
      setActiveRoleState(verifiedUser.roles[0] ?? null);
      setActiveJurisdictionState(verifiedUser.jurisdictions[0] ?? null);
    } finally {
      setLoading(false);
    }
  }, [settings.court]);

  useEffect(() => configureAuth({
    getAccessToken: () => accessToken,
    refresh,
    onAuthFailure: () => {
      setAccessToken(null);
      setUser(null);
      setActiveRoleState(null);
      setActiveJurisdictionState(null);
    },
  }), [accessToken, refresh]);

  const value = useMemo<AuthContextValue>(() => ({
    accessToken,
    user,
    activeRole,
    activeJurisdiction,
    loading,
    restoring,
    login,
    logout,
    refresh,
    setActiveRole: (role: string) => setActiveRoleState((current) => user?.roles.includes(role) ? role : current),
    setActiveJurisdiction: (jurisdiction: string) =>
      setActiveJurisdictionState((current) => user?.jurisdictions.includes(jurisdiction) ? jurisdiction : current),
    hasPermission: (permission) => !!user?.permissions.includes(permission),
  }), [accessToken, user, activeRole, activeJurisdiction, loading, restoring, login, logout, refresh]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
