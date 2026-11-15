import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { AlertTriangle, Ban, CheckCircle2, Info, Loader2, RefreshCw, ServerCrash, ShieldAlert, WifiOff, X, XCircle } from "lucide-react";
import { ApiError } from "../../lib/http";

/* ---------- surfaces ---------- */
export function Panel({ children, className = "", tone = "card" }: { children: ReactNode; className?: string; tone?: "card" | "panel" | "well" }) {
  const bg = tone === "panel" ? "bg-panel" : tone === "well" ? "bg-well" : "bg-card";
  return <section className={`rounded-[2px] border border-ink ${bg} shadow-hard ${className}`}>{children}</section>;
}
export function PanelHead({ title, right, icon }: { title: ReactNode; right?: ReactNode; icon?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-ink px-4 py-2.5">
      <h2 className="flex items-center gap-2 text-[15px] font-semibold tracking-tight">{icon}{title}</h2>
      {right}
    </header>
  );
}
export const Label = ({ children }: { children: ReactNode }) => <span className="label-sm text-ink-soft">{children}</span>;

/* ---------- buttons ---------- */
type Variant = "primary" | "secondary" | "danger" | "ghost";
const VARIANT: Record<Variant, string> = {
  primary: "bg-ink text-olive-soft border-ink hover:-translate-y-px hover:shadow-hard-sm",
  secondary: "bg-card text-ink border-ink hover:bg-olive-soft hover:-translate-y-px hover:shadow-hard-sm",
  danger: "bg-bad text-white border-ink hover:-translate-y-px hover:shadow-hard-sm",
  ghost: "bg-transparent text-ink border-transparent hover:border-ink",
};
export function Btn({ variant = "secondary", busy, className = "", children, disabled, why, ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean; /** reason shown when disabled */ why?: string }) {
  return (
    <button
      {...rest}
      disabled={disabled || busy}
      title={disabled && why ? why : rest.title}
      aria-busy={busy || undefined}
      className={`inline-flex items-center justify-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0 disabled:hover:shadow-none ${VARIANT[variant]} ${className}`}
    >
      {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
      {children}
    </button>
  );
}

/* ---------- tags ---------- */
export type Tone = "neutral" | "ok" | "bad" | "warn" | "info" | "ink" | "olive";
const TONE: Record<Tone, string> = {
  neutral: "bg-card text-ink border-ink",
  ok: "bg-ok-bg text-ok border-ok",
  bad: "bg-bad-bg text-bad border-bad",
  warn: "bg-[#fefbe6] text-warn border-[#d9c200]",
  info: "bg-steel text-[#354a52] border-[#4a5f68]",
  ink: "bg-ink text-olive-soft border-ink",
  olive: "bg-olive-soft text-ink border-ink",
};
export function Tag({ tone = "neutral", children, dot, className = "" }: { tone?: Tone; children: ReactNode; dot?: boolean; className?: string }) {
  return (
    <span className={`inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] ${TONE[tone]} ${className}`}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}
export const MockTag = ({ className = "" }: { className?: string }) => (
  <Tag tone="warn" className={className}><AlertTriangle className="h-3 w-3" />MOCK / DEMO</Tag>
);

/* ---------- form controls ---------- */
const FIELD = "w-full rounded-[2px] border border-ink bg-white px-2.5 py-1.5 text-[14px] outline-none focus:outline-2 focus:outline-ink disabled:bg-well disabled:text-ink-soft";
export function Field({ label, hint, error, children }: { label: string; hint?: ReactNode; error?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="label-sm block text-ink-soft">{label}</label>
      {children(id)}
      {error ? <p className="text-xs font-medium text-bad" role="alert">{error}</p> : hint ? <p className="text-xs text-ink-soft">{hint}</p> : null}
    </div>
  );
}
export const TextInput = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={`${FIELD} ${p.className ?? ""}`} />;
export const SelectInput = (p: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={`${FIELD} ${p.className ?? ""}`} />;
export const TextArea = (p: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={`${FIELD} ${p.className ?? ""}`} />;

export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { id: T; label: ReactNode }[]; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-3xl border border-ink bg-card p-1 shadow-hard-sm">
      {options.map((o) => (
        <button key={o.id} role="tab" aria-selected={o.id === value} onClick={() => onChange(o.id)}
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-semibold transition ${o.id === value ? "bg-ink text-olive-soft" : "hover:bg-olive-soft"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
export function Chip({ active, onClick, children }: { active?: boolean; onClick?: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} aria-pressed={active}
      className={`rounded-full border border-ink px-2.5 py-0.5 text-[12px] font-semibold transition ${active ? "bg-ink text-olive-soft" : "bg-card hover:bg-olive-soft"}`}>{children}</button>
  );
}

/* ---------- overlays ---------- */
function useEscape(onClose: () => void) {
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [onClose]);
}
export function Drawer({ title, onClose, children, width = "max-w-xl" }: { title: ReactNode; onClose: () => void; children: ReactNode; width?: string }) {
  useEscape(onClose);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <div className="bru fixed inset-0 z-40 flex justify-end bg-ink/40">
      <div className="absolute inset-0" onClick={onClose} aria-hidden />
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : "Details"}
        className={`relative flex h-full w-full ${width} flex-col border-l border-ink bg-card shadow-hard-lg outline-none`}>
        <header className="flex items-center justify-between border-b border-ink bg-panel px-4 py-3">
          <h2 className="text-base font-semibold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="rounded-full border border-ink bg-card p-1 hover:bg-olive-soft"><X className="h-4 w-4" /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  );
}
export function Dialog({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  useEscape(onClose);
  return (
    <div className="bru fixed inset-0 z-50 flex items-center justify-center bg-ink/50 px-4">
      <div className="absolute inset-0" onClick={onClose} aria-hidden />
      <div role="dialog" aria-modal="true" aria-label={title} className="relative w-full max-w-md rounded-[2px] border border-ink bg-card shadow-hard-lg">
        <header className="flex items-center justify-between border-b border-ink bg-panel px-4 py-2.5">
          <h2 className="font-semibold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="rounded-full p-1 hover:bg-olive-soft"><X className="h-4 w-4" /></button>
        </header>
        <div className="max-h-[70vh] overflow-y-auto p-4 text-sm">{children}</div>
        {footer && <footer className="flex justify-end gap-2 border-t border-ink px-4 py-2.5">{footer}</footer>}
      </div>
    </div>
  );
}
export function ConfirmDialog({ title, body, confirmLabel, danger, busy, onConfirm, onClose }: { title: string; body: ReactNode; confirmLabel: string; danger?: boolean; busy?: boolean; onConfirm: () => void; onClose: () => void }) {
  return (
    <Dialog title={title} onClose={onClose}
      footer={<><Btn onClick={onClose}>Cancel</Btn><Btn variant={danger ? "danger" : "primary"} busy={busy} onClick={onConfirm}>{confirmLabel}</Btn></>}>
      {body}
    </Dialog>
  );
}

/* ---------- toasts (no sensitive payloads: callers pass short generic text) ---------- */
interface ToastItem { id: number; tone: "ok" | "bad" | "info"; title: string; text?: string }
const ToastCtx = createContext<(t: Omit<ToastItem, "id">) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const n = useRef(0);
  const push = useCallback((t: Omit<ToastItem, "id">) => {
    const id = ++n.current;
    setItems((x) => [...x, { ...t, id }]);
    window.setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 5000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="bru pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-2" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`pointer-events-auto flex gap-2 rounded-[2px] border border-ink bg-card p-3 shadow-hard ${t.tone === "bad" ? "border-l-4 border-l-bad" : t.tone === "ok" ? "border-l-4 border-l-ok" : ""}`}>
            {t.tone === "ok" ? <CheckCircle2 className="mt-0.5 h-4 w-4 text-ok" /> : t.tone === "bad" ? <XCircle className="mt-0.5 h-4 w-4 text-bad" /> : <Info className="mt-0.5 h-4 w-4" />}
            <div className="min-w-0 flex-1 text-sm"><p className="font-semibold">{t.title}</p>{t.text && <p className="text-xs text-ink-soft">{t.text}</p>}</div>
            <button aria-label="Dismiss" onClick={() => setItems((x) => x.filter((i) => i.id !== t.id))}><X className="h-3.5 w-3.5" /></button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/* ---------- async states ---------- */
export function Skeleton({ lines = 3, className = "" }: { lines?: number; className?: string }) {
  return (
    <div className={`space-y-2 ${className}`} role="status" aria-label="Loading">
      {Array.from({ length: lines }).map((_, i) => <div key={i} className="h-4 animate-pulse rounded-[2px] bg-line/70" style={{ width: `${90 - i * 14}%` }} />)}
    </div>
  );
}
export function EmptyBlock({ title, text, action }: { title: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 border border-dashed border-ink-soft bg-well px-4 py-8 text-center">
      <p className="font-semibold">{title}</p>
      {text && <p className="max-w-md text-sm text-ink-soft">{text}</p>}
      {action}
    </div>
  );
}

export type ErrorKind = "unreachable" | "unauthenticated" | "denied" | "notfound" | "conflict" | "upstream" | "circuit" | "other";
export function classify(e: unknown): ErrorKind {
  if (!(e instanceof ApiError)) return "other";
  if (e.status === 0) return "unreachable";
  if (e.status === 401) return "unauthenticated";
  if (e.status === 403) return "denied";
  if (e.status === 404) return "notfound";
  if (e.status === 409) return "conflict";
  if (e.status === 502) return "upstream";
  if (e.status === 503) return "circuit";
  return "other";
}
const ERR_META: Record<ErrorKind, { title: string; icon: ReactNode }> = {
  unreachable: { title: "Backend unreachable", icon: <WifiOff className="h-5 w-5" /> },
  unauthenticated: { title: "Identity headers missing (401)", icon: <ShieldAlert className="h-5 w-5" /> },
  denied: { title: "Permission denied (403)", icon: <Ban className="h-5 w-5" /> },
  notfound: { title: "Not found (404)", icon: <XCircle className="h-5 w-5" /> },
  conflict: { title: "Conflict (409)", icon: <AlertTriangle className="h-5 w-5" /> },
  upstream: { title: "Upstream failure (502)", icon: <ServerCrash className="h-5 w-5" /> },
  circuit: { title: "Circuit open / service unavailable (503)", icon: <ServerCrash className="h-5 w-5" /> },
  other: { title: "Request failed", icon: <XCircle className="h-5 w-5" /> },
};
/** `neutral404` replaces the 404 text so restricted resources never confirm existence. */
export function ApiErrorView({ error, onRetry, neutral404, compact }: { error: Error; onRetry?: () => void; neutral404?: string; compact?: boolean }) {
  const kind = classify(error);
  const meta = ERR_META[kind];
  const neutral = kind === "notfound" && neutral404;
  return (
    <div role="alert" className={`flex items-start gap-3 border border-ink ${neutral ? "bg-well" : "bg-bad-bg"} ${compact ? "p-2.5" : "p-4"} shadow-hard-sm`}>
      <span className={neutral ? "text-ink" : "text-bad"}>{meta.icon}</span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold">{neutral ? "Unavailable" : meta.title}</p>
        <p className="break-words text-ink-soft">{neutral ? neutral404 : error.message}</p>
        {kind === "unreachable" && <p className="mt-1 text-xs text-ink-soft">Set the court backend address under Settings.</p>}
      </div>
      {onRetry && kind !== "denied" && !neutral && <Btn onClick={onRetry}><RefreshCw className="h-3.5 w-3.5" />Retry</Btn>}
    </div>
  );
}

export function Notice({ tone = "info", title, children }: { tone?: "info" | "warn" | "bad"; title?: string; children: ReactNode }) {
  const c = tone === "warn" ? "bg-[#fefbe6] border-[#d9c200]" : tone === "bad" ? "bg-bad-bg border-bad" : "bg-steel/60 border-[#4a5f68]";
  return (
    <div className={`flex gap-2 rounded-[2px] border ${c} p-2.5 text-[13px]`}>
      <Info className="mt-0.5 h-4 w-4 shrink-0" />
      <div>{title && <p className="font-semibold">{title}</p>}<div className="text-ink-soft">{children}</div></div>
    </div>
  );
}

export function KV({ k, v }: { k: string; v: ReactNode }) {
  return <div className="flex justify-between gap-3 border-b border-line py-1 text-[13px] last:border-0"><dt className="text-ink-soft">{k}</dt><dd className="min-w-0 break-words text-right font-medium">{v}</dd></div>;
}
