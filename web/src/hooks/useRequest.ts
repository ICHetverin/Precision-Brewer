import { useCallback, useEffect, useRef, useState } from 'react';

interface Settled<T> {
  key: string;
  data?: T;
  error?: Error;
}

export interface RequestState<T> {
  data: T | undefined;
  error: Error | undefined;
  isLoading: boolean;
  reload: () => void;
  refresh: () => void;
  setData: (updater: (prev: T) => T) => void;
}

export function useRequest<T>(key: string | null, fetcher: (signal: AbortSignal) => Promise<T>): RequestState<T> {
  const [reloadToken, setReloadToken] = useState(0);
  const [refreshToken, setRefreshToken] = useState(0);
  const [settled, setSettled] = useState<Settled<T> | null>(null);

  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  const requestKey = key === null ? null : `${key}#${reloadToken}`;

  useEffect(() => {
    if (requestKey === null) return;
    const controller = new AbortController();
    fetcherRef.current(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setSettled({ key: requestKey, data });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setSettled({ key: requestKey, error: error instanceof Error ? error : new Error(String(error)) });
      },
    );
    return () => controller.abort();
  }, [requestKey, refreshToken]);

  const isCurrent = settled !== null && settled.key === requestKey;

  const reload = useCallback(() => setReloadToken((t) => t + 1), []);
  const refresh = useCallback(() => setRefreshToken((t) => t + 1), []);
  const setData = useCallback(
    (updater: (prev: T) => T) =>
      setSettled((s) => (s && s.data !== undefined ? { ...s, data: updater(s.data) } : s)),
    [],
  );

  return {
    data: isCurrent ? settled.data : undefined,
    error: isCurrent ? settled.error : undefined,
    isLoading: requestKey !== null && !isCurrent,
    reload,
    refresh,
    setData,
  };
}
