import {formatMoney, labelOf, ORDER_STATES, statusTone} from '../lib/format';
import type {StatisticsGroup} from '../types/api';

const BAR_FILL = {
  ok: '#1E6F43',
  warn: '#D9822B',
  info: '#2558A8',
  err: '#C0392B',
  neutral: '#8C8277',
};

export function OrderStatusChart({groups}: {groups: StatisticsGroup[]}) {
  const counts = ORDER_STATES.map((s) => ({
    status: s,
    label: labelOf(s),
    count: Number(groups.find((g) => g.status === s)?.orders_count ?? 0),
    fill: BAR_FILL[statusTone(s)],
  }));
  const max = Math.max(1, ...counts.map((c) => c.count));
  const total = counts.reduce((sum, c) => sum + c.count, 0);

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between text-xs text-ink-muted">
        <span>按订单状态分布</span>
        <span className="tabular">合计 {total} 单</span>
      </div>
      <div className="space-y-2">
        {counts.map((row) => {
          const pct = Math.round((row.count / max) * 100);
          return (
            <div key={row.status} className="grid grid-cols-[64px_1fr_44px] items-center gap-3 text-xs">
              <span className="text-ink-secondary truncate">{row.label}</span>
              <div className="h-2.5 rounded-full bg-parchment overflow-hidden">
                <svg className="w-full h-full block" preserveAspectRatio="none" viewBox="0 0 100 10">
                  <rect
                    x="0"
                    y="0"
                    width={row.count > 0 ? Math.max(3, pct) : 0}
                    height="10"
                    rx="5"
                    fill={row.fill}
                  />
                </svg>
              </div>
              <span className="text-right font-medium text-ink tabular">{row.count}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function FundBreakdownBar({
  paid,
  refunded,
  pending,
  failed,
  net,
}: {
  paid: number;
  refunded: number;
  pending: number;
  failed: number;
  net: number;
}) {
  const denom = Math.max(1, paid);
  const netPct = Math.max(0, Math.min(100, (net / denom) * 100));
  const refPct = Math.max(0, Math.min(100 - netPct, (refunded / denom) * 100));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-ink-muted">
        <span>模拟资金构成（净额 = 实收 − 成功退款）</span>
        <span className="tabular font-medium text-ink">实收 {formatMoney(paid)}</span>
      </div>
      <div className="h-4 rounded-full bg-parchment overflow-hidden">
        <svg className="w-full h-full block" preserveAspectRatio="none" viewBox="0 0 100 16">
          <rect x="0" y="0" width={netPct} height="16" fill="#1E6F43" />
          <rect x={netPct} y="0" width={refPct} height="16" fill="#C94B26" />
        </svg>
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-ink-secondary tabular">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-sage" />
          净额 {formatMoney(net)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-brand" />
          成功退款 {formatMoney(refunded)}
        </span>
        {pending > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-amberwarm" />
            待完成退款 {formatMoney(pending)}
          </span>
        )}
        {failed > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-crimson" />
            退款失败 {formatMoney(failed)}
          </span>
        )}
      </div>
    </div>
  );
}
