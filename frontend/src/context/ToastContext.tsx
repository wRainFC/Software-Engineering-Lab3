import {AlertCircle, CheckCircle2, Info, TriangleAlert, X} from 'lucide-react';
import {createContext, useCallback, useContext, useState, type ReactNode} from 'react';

export type ToastKind = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}

interface ToastContextValue {
  notify: (message: string, kind?: ToastKind) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

let nextId = 1;

const KIND_STYLE: Record<ToastKind, {box: string; icon: typeof Info}> = {
  success: {
    box: 'bg-ivory border-sage-border text-ink',
    icon: CheckCircle2,
  },
  error: {
    box: 'bg-ivory border-crimson-border text-ink',
    icon: AlertCircle,
  },
  warning: {
    box: 'bg-ivory border-amberwarm-border text-ink',
    icon: TriangleAlert,
  },
  info: {
    box: 'bg-ivory border-stone-line text-ink',
    icon: Info,
  },
};

const ICON_COLOR: Record<ToastKind, string> = {
  success: 'text-sage',
  error: 'text-crimson',
  warning: 'text-amberwarm',
  info: 'text-brand',
};

export function ToastProvider({children}: {children: ReactNode}) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (message: string, kind: ToastKind = 'info') => {
      const id = nextId++;
      setItems((prev) => [...prev.slice(-3), {id, kind, message}]);
      window.setTimeout(() => dismiss(id), 5200);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{notify}}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-[min(420px,calc(100vw-2.5rem))] pointer-events-none"
      >
        {items.map((item) => {
          const {box, icon: Icon} = KIND_STYLE[item.kind];
          return (
            <div
              key={item.id}
              className={`pointer-events-auto animate-fade-in flex items-start gap-2.5 rounded-2xl border px-4 py-3 shadow-lift ${box}`}
            >
              <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${ICON_COLOR[item.kind]}`} />
              <p className="text-sm leading-snug flex-1 break-words">{item.message}</p>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                className="text-ink-muted hover:text-ink transition-colors p-0.5 -mr-1"
                aria-label="关闭提示"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
