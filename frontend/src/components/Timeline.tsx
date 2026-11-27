import {formatDateTime, labelOf, statusTone} from '../lib/format';
import type {OrderEvent} from '../types/api';

const DOT_TONE = {
  ok: 'bg-sage ring-sage-soft',
  warn: 'bg-amberwarm ring-amberwarm-soft',
  info: 'bg-slateinfo ring-slateinfo-soft',
  err: 'bg-crimson ring-crimson-soft',
  neutral: 'bg-brand ring-brand-soft',
};

export function Timeline({events}: {events: OrderEvent[]}) {
  if (!events.length) {
    return <p className="text-sm text-ink-muted">暂无履约记录</p>;
  }
  return (
    <ol className="relative space-y-4">
      {events.map((ev, i) => {
        const isLast = i === events.length - 1;
        const tone = statusTone(ev.after_state);
        return (
          <li key={`${ev.at_time}-${i}`} className="relative pl-6">
            {!isLast && (
              <span className="absolute left-[5px] top-3 bottom-[-18px] w-[2px] bg-stone-subtle" />
            )}
            <span
              className={`absolute left-0 top-1.5 w-3 h-3 rounded-full ring-4 ${
                isLast ? DOT_TONE[tone] : 'bg-stone-hover ring-parchment'
              }`}
            />
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-sm font-medium text-ink">
                {labelOf(ev.action)}
                {ev.after_state && (
                  <span className="text-ink-muted font-normal">
                    {' '}
                    → <span className="text-ink-secondary">{labelOf(ev.after_state)}</span>
                  </span>
                )}
              </span>
              <time className="text-xs text-ink-muted tabular">{formatDateTime(ev.at_time)}</time>
            </div>
            {ev.reason && (
              <p className="mt-1 text-xs text-ink-secondary bg-canvas rounded-lg px-2.5 py-1.5 border border-stone-subtle break-words">
                {ev.reason}
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
