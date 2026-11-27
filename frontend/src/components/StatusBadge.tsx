import {labelOf, refundLabel, statusTone, type Tone} from '../lib/format';

const TONE_CLASS: Record<Tone, string> = {
  ok: 'bg-sage-soft text-sage border-sage-border',
  warn: 'bg-amberwarm-soft text-amberwarm border-amberwarm-border',
  info: 'bg-slateinfo-soft text-slateinfo border-slateinfo-border',
  err: 'bg-crimson-soft text-crimson border-crimson-border',
  neutral: 'bg-parchment text-ink-secondary border-stone-line',
};

const DOT_CLASS: Record<Tone, string> = {
  ok: 'bg-sage',
  warn: 'bg-amberwarm',
  info: 'bg-slateinfo',
  err: 'bg-crimson',
  neutral: 'bg-ink-muted',
};

export function StatusBadge({
  code,
  text,
  refund = false,
  dot = true,
  className = '',
}: {
  code: string | null | undefined;
  text?: string;
  refund?: boolean;
  dot?: boolean;
  className?: string;
}) {
  const tone = statusTone(code);
  const display = text ?? (refund ? refundLabel(code) : labelOf(code));
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${TONE_CLASS[tone]} ${className}`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${DOT_CLASS[tone]}`} />}
      {display}
    </span>
  );
}
