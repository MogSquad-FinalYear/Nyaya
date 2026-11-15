import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export interface BackendSettings {
  cernpix: string; // Deepfake detection (Flask) — default port 8010
  legalrag: string; // Legal RAG (FastAPI)      — default port 8000
  videorag: string; // VideoRAG (FastAPI)       — default port 8001
  court: string; // Court case management (FastAPI) — default port 8020
}

export const DEFAULT_SETTINGS: BackendSettings = {
  cernpix: import.meta.env.VITE_CERNPIX_URL,
  legalrag: import.meta.env.VITE_LEGALRAG_URL,
  videorag: import.meta.env.VITE_VIDEORAG_URL,
  court: import.meta.env.VITE_COURT_URL,
};

interface SettingsContextValue {
  settings: BackendSettings;
  updateSettings: (next: BackendSettings) => void;
  resetSettings: () => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings] = useState<BackendSettings>(DEFAULT_SETTINGS);

  const value = useMemo<SettingsContextValue>(
    () => ({
      settings,
      updateSettings: () => {},
      resetSettings: () => {},
    }),
    [settings],
  );

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings must be used within SettingsProvider");
  return ctx;
}
