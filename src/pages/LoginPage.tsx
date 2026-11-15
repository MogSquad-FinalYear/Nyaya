import { type FormEvent, type ReactNode, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useAuth } from "../lib/auth";
import { Btn, Field, TextInput } from "../components/bru/ui";
import { RegisterPage } from "./RegisterPage";

export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="bru flex min-h-screen items-center justify-center bg-canvas px-4">
      <div className="w-full max-w-sm border border-ink bg-card p-6 shadow-hard-lg">
        <p className="text-3xl font-bold tracking-tighter">NYAYA</p>
        <p className="mb-5 mt-1 text-sm text-ink-soft">{title}</p>
        {children}
      </div>
    </main>
  );
}

export function PasswordField({ label, value, onChange, autoComplete }: { label: string; value: string; onChange: (v: string) => void; autoComplete: string }) {
  const [show, setShow] = useState(false);
  return (
    <Field label={label}>{(id) => (
      <span className="relative block">
        <TextInput id={id} required type={show ? "text" : "password"} autoComplete={autoComplete} value={value} onChange={(e) => onChange(e.target.value)} className="!pr-9" />
        <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-2 top-1/2 -translate-y-1/2">
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </span>)}
    </Field>
  );
}

export function LoginPage() {
  const { login, loading } = useAuth();
  const [registering, setRegistering] = useState(false);
  const [userId, setUserId] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  if (registering) return <RegisterPage onBack={() => setRegistering(false)} />;

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError("");
    try { await login(userId.trim(), password); } catch (err) { setError(err instanceof Error ? err.message : "Unable to sign in"); }
  };
  return (
    <AuthLayout title="Sign in">
      <form onSubmit={submit} className="space-y-4">
        {error && <p role="alert" className="border border-bad bg-bad-bg px-3 py-2 text-sm text-bad">{error}</p>}
        <Field label="User ID">{(id) => <TextInput id={id} required autoComplete="username" value={userId} onChange={(e) => setUserId(e.target.value)} />}</Field>
        <PasswordField label="Password" value={password} onChange={setPassword} autoComplete="current-password" />
        <Btn type="submit" variant="primary" busy={loading} className="w-full">Sign in</Btn>
        <Btn type="button" className="w-full" onClick={() => setRegistering(true)}>Create account</Btn>
      </form>
    </AuthLayout>
  );
}
