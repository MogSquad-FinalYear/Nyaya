import { useCallback, useEffect, useRef, useState } from "react";

export interface AsyncState<T> {
  data: T | undefined;
  error: Error | undefined;
  loading: boolean;
  reload: () => void;
}

/** Fetch-on-mount/deps with unmount safety and stale-response protection.
 * `fn` receives an AbortSignal that is aborted on dep change / unmount. */
export function useAsync<T>(fn: (signal: AbortSignal) => Promise<T>, deps: unknown[], enabled = true): AsyncState<T> {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<Error>();
  const [loading, setLoading] = useState(enabled);
  const [tick, setTick] = useState(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    if (!enabled) { setLoading(false); return; }
    const ac = new AbortController();
    setLoading(true);
    setError(undefined);
    fnRef.current(ac.signal).then(
      (d) => { if (!ac.signal.aborted) { setData(d); setLoading(false); } },
      (e: Error) => { if (!ac.signal.aborted && e.name !== "AbortError") { setError(e); setLoading(false); } },
    );
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick, enabled]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, loading, reload };
}
