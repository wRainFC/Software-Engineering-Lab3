import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type DependencyList,
  type Dispatch,
  type SetStateAction,
} from 'react';
import {useToast} from '../context/ToastContext';
import {isAbortError} from '../lib/api';

export interface AsyncResourceOptions<T> {
  enabled?: boolean;
  errorMessage?: string;
  silentError?: boolean;
  onBusyChange?: (busy: boolean) => void;
  onSuccess?: (data: T) => void;
}

export interface AsyncResourceResult<T> {
  data: T | null;
  setData: Dispatch<SetStateAction<T | null>>;
  initialLoading: boolean;
  loading: boolean;
  error: string;
  reload: () => Promise<T | null>;
}

/**
 * Shared async loader with AbortController cancellation, stale-response protection,
 * optional global busy reporting, and safe error-handled reload.
 */
export function useAsyncResource<T>(
  fetcher: (signal: AbortSignal) => Promise<T>,
  deps: DependencyList,
  options: AsyncResourceOptions<T> = {},
): AsyncResourceResult<T> {
  const {notify} = useToast();
  const enabled = options.enabled ?? true;

  const [data, setData] = useState<T | null>(null);
  const [initialLoading, setInitialLoading] = useState(enabled);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const optionsRef = useRef(options);
  optionsRef.current = options;

  const controllerRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      controllerRef.current?.abort();
    };
  }, []);

  const execute = useCallback(
    async (reportBusy: boolean): Promise<T | null> => {
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;

      let busyOpen = false;
      const closeBusy = () => {
        if (busyOpen) {
          busyOpen = false;
          optionsRef.current.onBusyChange?.(false);
        }
      };

      if (reportBusy) {
        busyOpen = true;
        optionsRef.current.onBusyChange?.(true);
      }
      setLoading(true);
      setError('');

      try {
        const result = await fetcherRef.current(controller.signal);
        if (controller.signal.aborted || !mountedRef.current) {
          return null;
        }
        setData(result);
        optionsRef.current.onSuccess?.(result);
        return result;
      } catch (err) {
        if (controller.signal.aborted || isAbortError(err) || !mountedRef.current) {
          return null;
        }
        const msg =
          err instanceof Error && err.message
            ? err.message
            : (optionsRef.current.errorMessage ?? '加载数据失败');
        setError(msg);
        if (!optionsRef.current.silentError) {
          notify(msg, 'error');
        }
        return null;
      } finally {
        closeBusy();
        if (mountedRef.current && controllerRef.current === controller) {
          setLoading(false);
          setInitialLoading(false);
        }
      }
    },
    [notify],
  );

  useEffect(() => {
    if (!enabled) {
      setInitialLoading(false);
      return;
    }
    void execute(true);
    return () => {
      controllerRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, execute, ...deps]);

  const reload = useCallback(() => execute(false), [execute]);

  return {data, setData, initialLoading, loading, error, reload};
}
