import {AlertTriangle, Check, XCircle} from 'lucide-react';
import type {OrderStatus} from '../types/api';

const MAIN_STEPS: {key: OrderStatus; title: string}[] = [
  {key: 'WAITING', title: '待接单'},
  {key: 'ACCEPTED', title: '已接单'},
  {key: 'COOKING', title: '制作中'},
  {key: 'READY', title: '待配送'},
  {key: 'DELIVERING', title: '配送中'},
  {key: 'DELIVERED', title: '已送达'},
  {key: 'COMPLETED', title: '已完成'},
];

const STEP_INDEX: Record<OrderStatus, number> = {
  WAITING: 0,
  ACCEPTED: 1,
  COOKING: 2,
  READY: 3,
  DELIVERING: 4,
  EXCEPTION: 4,
  DELIVERED: 5,
  COMPLETED: 6,
  CANCELLED: -1,
};

export function OrderStepper({
  status,
  reason,
}: {
  status: OrderStatus;
  reason?: string | null;
}) {
  const isCancelled = status === 'CANCELLED';
  const isException = status === 'EXCEPTION';
  const activeIdx = STEP_INDEX[status];

  return (
    <div className="space-y-3">
      {isException && (
        <div className="flex items-start gap-2.5 rounded-xl bg-crimson-soft border border-crimson-border px-4 py-3 text-sm text-crimson">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">当前订单处于配送异常状态</p>
            {reason && <p className="text-xs mt-0.5 text-crimson/90">异常说明：{reason}</p>}
          </div>
        </div>
      )}
      {isCancelled && (
        <div className="flex items-start gap-2.5 rounded-xl bg-crimson-soft border border-crimson-border px-4 py-3 text-sm text-crimson">
          <XCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">订单已取消</p>
            {reason && <p className="text-xs mt-0.5 text-crimson/90">原因：{reason}</p>}
          </div>
        </div>
      )}

      {!isCancelled && (
        <div className="overflow-x-auto pb-1">
          <ol className="flex items-center min-w-[540px]">
            {MAIN_STEPS.map((step, idx) => {
              const done = idx < activeIdx || status === 'COMPLETED';
              const current = idx === activeIdx && status !== 'COMPLETED';
              const errCurrent = current && isException;

              return (
                <li key={step.key} className="relative flex-1 flex flex-col items-center">
                  {idx > 0 && (
                    <span
                      className={`absolute top-3.5 right-1/2 w-full h-[2px] -z-0 ${
                        idx <= activeIdx
                          ? errCurrent
                            ? 'bg-crimson/50'
                            : 'bg-brand'
                          : 'bg-stone-line'
                      }`}
                    />
                  )}
                  <span
                    className={`relative z-10 w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold border-2 transition-colors ${
                      errCurrent
                        ? 'bg-crimson text-white border-crimson'
                        : done
                          ? 'bg-brand text-white border-brand'
                          : current
                            ? 'bg-brand-soft text-brand border-brand'
                            : 'bg-white text-ink-muted border-stone-line'
                    }`}
                  >
                    {errCurrent ? (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    ) : done ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      idx + 1
                    )}
                  </span>
                  <span
                    className={`mt-2 text-xs whitespace-nowrap ${
                      errCurrent
                        ? 'font-semibold text-crimson'
                        : current
                          ? 'font-semibold text-brand-deep'
                          : done
                            ? 'text-ink'
                            : 'text-ink-muted'
                    }`}
                  >
                    {errCurrent ? '配送异常' : step.title}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </div>
  );
}
