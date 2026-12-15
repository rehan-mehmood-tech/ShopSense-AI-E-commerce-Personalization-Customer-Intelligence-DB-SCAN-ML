import { useEffect, useState } from "react";

type Result<T> = { data?: T; error?: string };
export type Resource<T> = Result<T> & { loading: boolean; retry: () => void };

export function useResource<T>(
  load: (signal: AbortSignal) => Promise<T>,
  key: string,
): Resource<T> {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; value: Result<T> }>();
  const requestKey = JSON.stringify([key, attempt]);
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ key: requestKey, value: { data } });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setResult({ key: requestKey, value: { error: error instanceof Error ? error.message : "Data could not be loaded." } });
        }
      },
    );
    return () => controller.abort();
    // The key is the identity of the request, including any parameters used by load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey]);
  const value = result?.key === requestKey ? result.value : undefined;
  return { ...value, loading: !value, retry: () => setAttempt((current) => current + 1) };
}

export function useDebounced(value: string, delay = 230): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}
