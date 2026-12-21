import { useEffect } from "react";
import { SettingsProvider } from "./lib/settings";
import { AuthProvider, useAuth } from "./lib/auth";
import { RouterProvider, useRouter } from "./lib/router";
import { ToastProvider } from "./components/bru/ui";
import { AppShell } from "./components/shell/AppShell";
import { LegalRagPage } from "./pages/LegalRagPage";
import { VideoRagPage } from "./pages/VideoRagPage";
import { LoginPage } from "./pages/LoginPage";
import { BoardPage } from "./features/board/BoardPage";
import { FilingPage } from "./features/filing/FilingPage";
import { DocumentsPage } from "./features/documents/DocumentsPage";
import { SchedulingPage } from "./features/scheduling/SchedulingPage";
import { ProtectedRoute } from "./auth/ProtectedRoute";

const starts = (p: string, base: string) => p === base || p.startsWith(base + "/");

function Routes() {
  const { path, navigate } = useRouter();
  useEffect(() => {
    if (path === "/" || path === "/index.html" || path === "/dashboard") navigate("/cases", { replace: true });
  }, [path, navigate]);

  let page: JSX.Element | null = null;
  if (starts(path, "/cases")) page = <BoardPage />;
  else if (path === "/filing") page = <ProtectedRoute all={["filing:submit"]}><FilingPage /></ProtectedRoute>;
  else if (starts(path, "/documents")) page = <ProtectedRoute all={["documents:read"]}><DocumentsPage /></ProtectedRoute>;
  else if (path === "/schedule" || path === "/hearings") page =
    <ProtectedRoute all={["scheduling:write"]}><SchedulingPage /></ProtectedRoute>;
  else if (path === "/law") page = <LegalRagPage />;
  else if (path === "/video") page = <VideoRagPage />;
  if (page) return starts(path, "/law") || starts(path, "/video") ? <div className="h-full">{page}</div> : page;
  return (
    <div className="bru p-8"><p className="text-2xl font-bold">Page not available</p>
      <button className="mt-3 rounded-full border border-ink bg-ink px-4 py-1.5 text-olive-soft" onClick={() => navigate("/cases")}>Back to cases</button></div>
  );
}

function AuthenticatedApp() {
  const { user, restoring } = useAuth();
  if (restoring) return <div className="min-h-screen bg-canvas" />;
  if (!user) return <LoginPage />;
  return (
    <RouterProvider>
      <ToastProvider>
        <AppShell><Routes /></AppShell>
      </ToastProvider>
    </RouterProvider>
  );
}

export default function App() {
  return (
    <SettingsProvider>
      <AuthProvider>
        <AuthenticatedApp />
      </AuthProvider>
    </SettingsProvider>
  );
}
