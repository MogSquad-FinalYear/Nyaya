import { type FormEvent, useState } from "react";
import { useAuth } from "../lib/auth";
import { Btn, Field, TextInput } from "../components/bru/ui";
import { AuthLayout, PasswordField } from "./LoginPage";

export function RegisterPage({ onBack }: { onBack: () => void }) {
  const { register, loading } = useAuth();
  const [userId, setUserId] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError("");
    if (password !== confirm) return setError("Passwords do not match.");
    try { await register(userId.trim(), name.trim(), password); } catch (err) { setError(err instanceof Error ? err.message : "Unable to register"); }
  };
  return (
    <AuthLayout title="Create a litigant account">
      <form onSubmit={submit} className="space-y-4">
        {error && <p role="alert" className="border border-bad bg-bad-bg px-3 py-2 text-sm text-bad">{error}</p>}
        <Field label="Full name">{(id) => <TextInput id={id} required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <Field label="User ID">{(id) => <TextInput id={id} required autoComplete="username" value={userId} onChange={(e) => setUserId(e.target.value)} />}</Field>
        <PasswordField label="Password" value={password} onChange={setPassword} autoComplete="new-password" />
        <PasswordField label="Confirm password" value={confirm} onChange={setConfirm} autoComplete="new-password" />
        <Btn type="submit" variant="primary" busy={loading} className="w-full">Create account</Btn>
        <Btn type="button" className="w-full" onClick={onBack}>Back to sign in</Btn>
      </form>
    </AuthLayout>
  );
}
