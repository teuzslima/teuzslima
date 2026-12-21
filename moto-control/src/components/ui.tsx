import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle, type LucideIcon } from 'lucide-react';

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(' ');
}

/* ------------------------------ Layout ------------------------------ */

export function Page({ title, subtitle, action, children }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-xl px-4 pb-32 safe-top animate-fade">
      <header className="flex items-end justify-between gap-3 pt-5 pb-4">
        <div className="min-w-0">
          <h1 className="text-[26px] font-semibold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-0.5 text-sm text-ink-2">{subtitle}</p>}
        </div>
        {action}
      </header>
      <div className="space-y-4">{children}</div>
    </div>
  );
}

export function Card({ children, className, onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  const C = onClick ? 'button' : 'div';
  return (
    <C
      onClick={onClick}
      className={cx(
        'block w-full rounded-2xl border border-line/70 bg-surface p-4 text-left',
        onClick && 'transition active:scale-[0.99] active:bg-surface-2',
        className,
      )}
    >
      {children}
    </C>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between px-1 pt-2">
      <h2 className="text-[13px] font-semibold uppercase tracking-wider text-ink-3">{children}</h2>
      {action}
    </div>
  );
}

/* ------------------------------ Buttons ------------------------------ */

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'income';
const variants: Record<Variant, string> = {
  primary: 'bg-brand text-on-brand hover:bg-brand-2',
  income: 'bg-brand text-on-brand hover:bg-brand-2',
  secondary: 'bg-surface-2 text-ink border border-line hover:bg-surface-3',
  ghost: 'text-ink-2 hover:bg-surface-2',
  danger: 'bg-expense text-white hover:brightness-110',
};

export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; icon?: LucideIcon; size?: 'md' | 'lg' | 'sm'; block?: boolean }
>(function Button({ variant = 'primary', icon: Icon, size = 'md', block, className, children, ...rest }, ref) {
  return (
    <button
      ref={ref}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition active:scale-[0.98] disabled:opacity-40 disabled:pointer-events-none',
        size === 'lg' && 'h-14 px-5 text-base',
        size === 'md' && 'h-11 px-4 text-[15px]',
        size === 'sm' && 'h-9 px-3 text-sm',
        block && 'w-full',
        variants[variant],
        className,
      )}
      {...rest}
    >
      {Icon && <Icon size={size === 'sm' ? 16 : 18} strokeWidth={2.2} />}
      {children}
    </button>
  );
});

export function IconButton({ icon: Icon, label, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={cx('grid h-10 w-10 place-items-center rounded-xl text-ink-2 transition hover:bg-surface-2 active:scale-95', className)}
      {...rest}
    >
      <Icon size={19} />
    </button>
  );
}

/* ------------------------------ Form ------------------------------ */

/** `group`: use quando o conteúdo é um grupo de botões (não um único campo), evitando <label> envolvendo botões. */
export function Field({ label, error, hint, children, className, group }: { label: string; error?: string; hint?: ReactNode; children: ReactNode; className?: string; group?: boolean }) {
  const Tag = group ? 'div' : 'label';
  return (
    <Tag className={cx('block', className)} {...(group ? { role: 'group', 'aria-label': label } : {})}>
      <span className="mb-1.5 block text-[13px] font-medium text-ink-2">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-xs text-expense">{error}</span> : hint ? <span className="mt-1 block text-xs text-ink-3">{hint}</span> : null}
    </Tag>
  );
}

const inputCls =
  'w-full rounded-xl border border-line bg-surface-2 px-3.5 h-12 text-ink placeholder:text-ink-3 outline-none transition focus:border-brand focus:bg-surface-3';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { prefix?: string; suffix?: string }>(
  function Input({ className, prefix, suffix, ...rest }, ref) {
    if (!prefix && !suffix) return <input ref={ref} className={cx(inputCls, className)} {...rest} />;
    return (
      <div className="relative">
        {prefix && <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3">{prefix}</span>}
        <input ref={ref} className={cx(inputCls, prefix && 'pl-10', suffix && 'pr-12', className)} {...rest} />
        {suffix && <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-ink-3">{suffix}</span>}
      </div>
    );
  },
);

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, children, ...rest }, ref) {
  return (
    <select ref={ref} className={cx(inputCls, 'appearance-none', className)} {...rest}>
      {children}
    </select>
  );
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...rest }, ref) {
  return <textarea ref={ref} rows={2} className={cx(inputCls, 'h-auto py-3', className)} {...rest} />;
});

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  size = 'md',
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode }[];
  size?: 'md' | 'lg';
}) {
  return (
    <div className="flex gap-1 rounded-xl border border-line bg-surface-2 p-1" role="radiogroup">
      {options.map((o) => (
        <button
          type="button"
          role="radio"
          aria-checked={value === o.value}
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'flex-1 rounded-lg px-2 font-semibold transition',
            size === 'lg' ? 'h-12 text-[15px]' : 'h-9 text-sm',
            value === o.value ? 'bg-brand text-on-brand shadow' : 'text-ink-2 hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Chips<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cx(
            'h-9 shrink-0 rounded-full border px-3.5 text-sm font-medium transition',
            value === o.value ? 'border-brand bg-brand text-on-brand' : 'border-line bg-surface text-ink-2',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------ Data display ------------------------------ */

type Tone = 'income' | 'expense' | 'warn' | 'neutral' | 'info';
const toneText: Record<Tone, string> = {
  income: 'text-income',
  expense: 'text-expense',
  warn: 'text-warn',
  neutral: 'text-ink',
  info: 'text-info',
};
const toneBg: Record<Tone, string> = {
  income: 'bg-income-soft text-income',
  expense: 'bg-expense-soft text-expense',
  warn: 'bg-warn-soft text-warn',
  neutral: 'bg-surface-3 text-ink-2',
  info: 'bg-[#0d2238] text-info',
};

export function Stat({
  label,
  value,
  tone = 'neutral',
  icon: Icon,
  sub,
  className,
}: {
  label: string;
  value: ReactNode;
  tone?: Tone;
  icon?: LucideIcon;
  sub?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx('rounded-2xl border border-line/70 bg-surface p-3.5', className)}>
      <div className="flex items-center gap-2 text-[12px] font-medium text-ink-2">
        {Icon && (
          <span className={cx('grid h-6 w-6 place-items-center rounded-lg', toneBg[tone])}>
            <Icon size={14} strokeWidth={2.4} />
          </span>
        )}
        <span className="truncate">{label}</span>
      </div>
      <div className={cx('mt-2 text-[19px] font-semibold tabular leading-tight', toneText[tone])}>{value}</div>
      {sub && <div className="mt-0.5 text-[11.5px] text-ink-3 leading-snug">{sub}</div>}
    </div>
  );
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: Tone }) {
  return <span className={cx('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold', toneBg[tone])}>{children}</span>;
}

export function Row({ label, value, tone = 'neutral', strong }: { label: ReactNode; value: ReactNode; tone?: Tone; strong?: boolean }) {
  return (
    <div className={cx('flex items-baseline justify-between gap-3 py-1.5', strong && 'border-t border-line pt-2.5 mt-1')}>
      <span className={cx('text-sm', strong ? 'font-semibold text-ink' : 'text-ink-2')}>{label}</span>
      <span className={cx('tabular text-right', strong ? 'text-base font-bold' : 'text-sm font-medium', toneText[tone])}>{value}</span>
    </div>
  );
}

export function ProgressBar({ ratio, tone = 'income' }: { ratio: number; tone?: Tone }) {
  const pct = Math.max(0, Math.min(1, ratio || 0)) * 100;
  const bar = tone === 'income' ? 'bg-income' : tone === 'warn' ? 'bg-warn' : tone === 'expense' ? 'bg-expense' : 'bg-info';
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-3" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cx('h-full rounded-full transition-all duration-500', bar)} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function EmptyState({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-line px-6 py-10 text-center">
      <div className="mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-surface-2 text-ink-3">
        <Icon size={22} />
      </div>
      <p className="font-semibold">{title}</p>
      {text && <p className="mt-1 max-w-xs text-sm text-ink-3">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function AlertBox({ level, title, detail, action }: { level: 'erro' | 'aviso' | 'info'; title: string; detail?: ReactNode; action?: ReactNode }) {
  const Icon = level === 'erro' ? XCircle : level === 'aviso' ? AlertTriangle : Info;
  const cls = level === 'erro' ? 'border-expense/40 bg-expense-soft text-expense' : level === 'aviso' ? 'border-warn/40 bg-warn-soft text-warn' : 'border-info/40 bg-[#0d2238] text-info';
  return (
    <div className={cx('flex gap-3 rounded-2xl border p-3.5', cls)} role="status">
      <Icon size={18} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{title}</p>
        {detail && <p className="mt-0.5 text-[13px] text-ink-2">{detail}</p>}
        {action && <div className="mt-2">{action}</div>}
      </div>
    </div>
  );
}

/* ------------------------------ Sheet (modal) ------------------------------ */

export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/70 backdrop-blur-[2px] animate-fade" onClick={onClose} />
      <div
        ref={ref}
        className="relative flex max-h-[92dvh] w-full max-w-xl flex-col rounded-t-3xl border border-line bg-surface shadow-2xl animate-sheet sm:rounded-3xl"
      >
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <h2 className="text-lg font-semibold">{title}</h2>
          <IconButton icon={X} label="Fechar" onClick={onClose} />
        </div>
        <div className="overflow-y-auto px-5 pb-4">{children}</div>
        {footer && <div className="border-t border-line px-5 pt-3 pb-4 safe-bottom">{footer}</div>}
      </div>
    </div>
  );
}

/* ------------------------------ Toast & Confirm ------------------------------ */

interface ToastItem {
  id: number;
  text: string;
  tone: 'success' | 'error' | 'info';
  action?: { label: string; onClick: () => void };
}
interface ConfirmState {
  title: string;
  text?: string;
  confirmLabel?: string;
  danger?: boolean;
  resolve: (v: boolean) => void;
}

const FeedbackCtx = createContext<{
  toast: (text: string, tone?: ToastItem['tone'], action?: ToastItem['action']) => void;
  confirm: (opts: Omit<ConfirmState, 'resolve'>) => Promise<boolean>;
} | null>(null);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirm] = useState<ConfirmState | null>(null);
  const seq = useRef(0);

  const toast = useCallback((text: string, tone: ToastItem['tone'] = 'success', action?: ToastItem['action']) => {
    const id = ++seq.current;
    setToasts((t) => [...t.slice(-2), { id, text, tone, action }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), action ? 6000 : 3200);
  }, []);

  const confirm = useCallback(
    (opts: Omit<ConfirmState, 'resolve'>) => new Promise<boolean>((resolve) => setConfirm({ ...opts, resolve })),
    [],
  );

  const close = (v: boolean) => {
    confirmState?.resolve(v);
    setConfirm(null);
  };

  return (
    <FeedbackCtx.Provider value={{ toast, confirm }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-[70] flex flex-col items-center gap-2 px-4 pt-[calc(env(safe-area-inset-top)+12px)]">
        {toasts.map((t) => {
          const Icon = t.tone === 'success' ? CheckCircle2 : t.tone === 'error' ? XCircle : Info;
          return (
            <div
              key={t.id}
              className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl border border-line bg-surface-2/95 px-4 py-3 shadow-xl backdrop-blur animate-rise"
              role="status"
            >
              <Icon size={18} className={t.tone === 'success' ? 'text-income' : t.tone === 'error' ? 'text-expense' : 'text-info'} />
              <span className="flex-1 text-sm">{t.text}</span>
              {t.action && (
                <button
                  className="text-sm font-semibold text-brand"
                  onClick={() => {
                    t.action!.onClick();
                    setToasts((x) => x.filter((y) => y.id !== t.id));
                  }}
                >
                  {t.action.label}
                </button>
              )}
            </div>
          );
        })}
      </div>
      {confirmState && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-6" role="alertdialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/70 animate-fade" onClick={() => close(false)} />
          <div className="relative w-full max-w-sm rounded-3xl border border-line bg-surface p-5 shadow-2xl animate-rise">
            <h3 className="text-lg font-semibold">{confirmState.title}</h3>
            {confirmState.text && <p className="mt-2 text-sm text-ink-2">{confirmState.text}</p>}
            <div className="mt-5 grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => close(false)}>
                Cancelar
              </Button>
              <Button variant={confirmState.danger ? 'danger' : 'primary'} onClick={() => close(true)} autoFocus>
                {confirmState.confirmLabel ?? 'Confirmar'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </FeedbackCtx.Provider>
  );
}

export function useFeedback() {
  const ctx = useContext(FeedbackCtx);
  if (!ctx) throw new Error('FeedbackProvider ausente');
  return ctx;
}
