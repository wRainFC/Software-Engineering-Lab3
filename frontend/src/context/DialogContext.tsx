import {X} from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';

interface ConfirmOptions {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

interface PromptOptions {
  title: string;
  description?: string;
  label: string;
  placeholder?: string;
  confirmLabel?: string;
  danger?: boolean;
  required?: boolean;
  maxLength?: number;
}

interface DialogContextValue {
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
  prompt: (opts: PromptOptions) => Promise<string | null>;
}

const DialogContext = createContext<DialogContextValue | null>(null);

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  maxWidth?: string;
}) {
  const titleId = useId();
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/40 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`animate-fade-in w-full ${maxWidth} rounded-2xl bg-ivory border border-stone-line shadow-modal overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-3 border-b border-stone-subtle">
          <div>
            <h3 id={titleId} className="text-base font-semibold text-ink">
              {title}
            </h3>
            {subtitle && <p className="text-xs text-ink-secondary mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-ink-muted hover:text-ink hover:bg-parchment transition-colors"
            aria-label="关闭弹窗"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-6 py-5 max-h-[78vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

type PendingDialog =
  | {kind: 'confirm'; opts: ConfirmOptions; resolve: (v: boolean) => void}
  | {kind: 'prompt'; opts: PromptOptions; resolve: (v: string | null) => void};

export function DialogProvider({children}: {children: ReactNode}) {
  const queueRef = useRef<PendingDialog[]>([]);
  const [dialog, setDialog] = useState<PendingDialog | null>(null);
  const [inputVal, setInputVal] = useState('');
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const enqueue = useCallback((entry: PendingDialog) => {
    queueRef.current.push(entry);
    if (queueRef.current.length === 1) {
      setDialog(entry);
    }
  }, []);

  const shiftQueue = useCallback((): PendingDialog | undefined => {
    const current = queueRef.current.shift();
    setDialog(queueRef.current[0] ?? null);
    return current;
  }, []);

  useEffect(() => {
    if (dialog?.kind === 'prompt') {
      setInputVal('');
      setError('');
      const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
      return () => window.clearTimeout(timer);
    }
  }, [dialog]);

  const confirm = useCallback(
    (opts: ConfirmOptions) => {
      return new Promise<boolean>((resolve) => {
        enqueue({kind: 'confirm', opts, resolve});
      });
    },
    [enqueue],
  );

  const prompt = useCallback(
    (opts: PromptOptions) => {
      return new Promise<string | null>((resolve) => {
        enqueue({kind: 'prompt', opts, resolve});
      });
    },
    [enqueue],
  );

  const closeDialog = useCallback(() => {
    const current = shiftQueue();
    if (!current) return;
    if (current.kind === 'confirm') current.resolve(false);
    else current.resolve(null);
  }, [shiftQueue]);

  const acceptConfirm = useCallback(() => {
    const current = shiftQueue();
    if (current?.kind === 'confirm') {
      current.resolve(true);
    }
  }, [shiftQueue]);

  const handlePromptSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!dialog || dialog.kind !== 'prompt') return;
    const trimmed = inputVal.trim();
    if (dialog.opts.required !== false && !trimmed) {
      setError('请填写原因或说明');
      return;
    }
    if (dialog.opts.maxLength && trimmed.length > dialog.opts.maxLength) {
      setError(`最多 ${dialog.opts.maxLength} 字`);
      return;
    }
    const current = shiftQueue();
    if (current?.kind === 'prompt') {
      current.resolve(trimmed);
    }
  };

  return (
    <DialogContext.Provider value={{confirm, prompt}}>
      {children}
      {dialog?.kind === 'confirm' && (
        <Modal open title={dialog.opts.title} onClose={closeDialog} maxWidth="max-w-md">
          {dialog.opts.description && (
            <p className="text-sm text-ink-secondary leading-relaxed">{dialog.opts.description}</p>
          )}
          <div className="flex justify-end gap-2.5 mt-6">
            <button type="button" className="btn-secondary" onClick={closeDialog}>
              {dialog.opts.cancelLabel ?? '取消'}
            </button>
            <button
              type="button"
              className={dialog.opts.danger ? 'btn-danger-solid' : 'btn-primary'}
              onClick={acceptConfirm}
            >
              {dialog.opts.confirmLabel ?? '确认'}
            </button>
          </div>
        </Modal>
      )}
      {dialog?.kind === 'prompt' && (
        <Modal
          open
          title={dialog.opts.title}
          subtitle={dialog.opts.description}
          onClose={closeDialog}
          maxWidth="max-w-md"
        >
          <form onSubmit={handlePromptSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                {dialog.opts.label}
              </label>
              <textarea
                ref={inputRef}
                className="editorial-textarea"
                value={inputVal}
                maxLength={dialog.opts.maxLength ?? 240}
                placeholder={dialog.opts.placeholder ?? '请输入详细说明…'}
                onChange={(e) => {
                  setInputVal(e.target.value);
                  if (error) setError('');
                }}
              />
              <div className="flex justify-between items-center mt-1">
                <span className="text-xs text-crimson">{error}</span>
                <span className="text-xs text-ink-muted tabular">
                  {inputVal.trim().length}/{dialog.opts.maxLength ?? 240}
                </span>
              </div>
            </div>
            <div className="flex justify-end gap-2.5 pt-1">
              <button type="button" className="btn-secondary" onClick={closeDialog}>
                取消
              </button>
              <button
                type="submit"
                className={dialog.opts.danger ? 'btn-danger-solid' : 'btn-primary'}
              >
                {dialog.opts.confirmLabel ?? '提交'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </DialogContext.Provider>
  );
}

export function useDialog(): DialogContextValue {
  const ctx = useContext(DialogContext);
  if (!ctx) throw new Error('useDialog must be used inside DialogProvider');
  return ctx;
}
