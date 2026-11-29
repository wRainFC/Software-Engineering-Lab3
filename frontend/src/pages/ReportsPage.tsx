import {BarChart3, ChevronLeft, ChevronRight, FileText} from 'lucide-react';
import {useMemo, useState, type FormEvent} from 'react';
import {PageSkeleton} from '../components/EmptyState';
import {FundBreakdownBar, OrderStatusChart} from '../components/MiniCharts';
import {StatusBadge} from '../components/StatusBadge';
import {useToast} from '../context/ToastContext';
import {useAsyncResource} from '../hooks/useAsyncResource';
import {api, qs} from '../lib/api';
import {formatDateTime, formatMoney, labelOf, parseBeijingInputToMs} from '../lib/format';
import type {AuditLog, Shop, StatisticsGroup} from '../types/api';

interface StatFilter {
  shop: string;
  from: string;
  until: string;
}

interface LogFilter {
  operator: string;
  order: string;
  action: string;
  from: string;
  until: string;
  offset: number;
}

const EMPTY_STAT: StatFilter = {shop: '', from: '', until: ''};
const EMPTY_LOG: LogFilter = {operator: '', order: '', action: '', from: '', until: '', offset: 0};

const ACTION_SUGGESTIONS = [
  'PLACE',
  'ACCEPT',
  'REJECT',
  'COOK',
  'READY',
  'ASSIGN',
  'PICK',
  'DELIVER',
  'CONFIRM',
  'CANCEL',
  'TIMEOUT',
  'REQUEST_CANCEL',
  'APPROVE',
  'DECLINE',
  'EXCEPTION',
  'RESTORE',
  'ABORT',
  'REFUND',
  'RETRY_REFUND',
  'SAVE_SHOP',
  'SAVE_DISH',
  'CLOSE',
  'CREATE_ACCOUNT',
  'ACCOUNT_ACCESS',
];

interface StatsPayload {
  shops: Shop[];
  groups: StatisticsGroup[];
}

export function ReportsPage({
  refreshSignal,
  onBusyChange,
}: {
  refreshSignal: number;
  onBusyChange?: (busy: boolean) => void;
}) {
  const {notify} = useToast();

  const [statDraft, setStatDraft] = useState<StatFilter>(EMPTY_STAT);
  const [statApplied, setStatApplied] = useState<StatFilter>(EMPTY_STAT);

  const [logDraft, setLogDraft] = useState<LogFilter>(EMPTY_LOG);
  const [logApplied, setLogApplied] = useState<LogFilter>(EMPTY_LOG);

  const {data: statsData, initialLoading} = useAsyncResource<StatsPayload>(
    async (signal) => {
      const query = qs({
        shop: statApplied.shop,
        from: parseBeijingInputToMs(statApplied.from),
        until: parseBeijingInputToMs(statApplied.until),
      });
      const [shops, groups] = await Promise.all([
        api<Shop[]>('/shops', 'GET', undefined, {signal}),
        api<StatisticsGroup[]>('/statistics' + (query ? '?' + query : ''), 'GET', undefined, {
          signal,
        }),
      ]);
      return {shops, groups};
    },
    [statApplied, refreshSignal],
    {
      errorMessage: '加载资金统计失败',
      onBusyChange,
    },
  );

  const {data: logsData} = useAsyncResource<AuditLog[]>(
    async (signal) => {
      const query = qs({
        operator: logApplied.operator.trim(),
        order: logApplied.order.trim(),
        action: logApplied.action.trim(),
        from: parseBeijingInputToMs(logApplied.from),
        until: parseBeijingInputToMs(logApplied.until),
        offset: logApplied.offset > 0 ? logApplied.offset : undefined,
      });
      return api<AuditLog[]>('/logs' + (query ? '?' + query : ''), 'GET', undefined, {signal});
    },
    [logApplied, refreshSignal],
    {
      errorMessage: '加载审计日志失败',
      onBusyChange,
    },
  );

  const shops = statsData?.shops ?? [];
  const groups = statsData?.groups ?? [];
  const logs = logsData ?? [];

  const totals = useMemo(() => {
    const sum = (key: keyof Omit<StatisticsGroup, 'status'>) =>
      groups.reduce((acc, g) => acc + Number(g[key] ?? 0), 0);
    return {
      orders_count: sum('orders_count'),
      receivable: sum('receivable'),
      paid: sum('paid'),
      refunded: sum('refunded'),
      pending: sum('pending'),
      failed: sum('failed'),
      net: sum('net'),
    };
  }, [groups]);

  const validateTimeRange = (from: string, until: string): boolean => {
    const fromMs = parseBeijingInputToMs(from);
    const untilMs = parseBeijingInputToMs(until);
    if (fromMs !== undefined && untilMs !== undefined && fromMs >= untilMs) {
      notify('起始时间必须早于截止时间', 'warning');
      return false;
    }
    return true;
  };

  const submitStat = (e: FormEvent) => {
    e.preventDefault();
    if (!validateTimeRange(statDraft.from, statDraft.until)) return;
    setStatApplied({...statDraft});
  };

  const submitLogs = (e: FormEvent) => {
    e.preventDefault();
    if (!validateTimeRange(logDraft.from, logDraft.until)) return;
    setLogApplied({...logDraft, offset: 0});
  };

  if (initialLoading) return <PageSkeleton cards={4} />;

  const kpis: {label: string; value: string; accent?: string}[] = [
    {label: '订单总数', value: String(totals.orders_count)},
    {label: '应收总额', value: formatMoney(totals.receivable)},
    {label: '模拟实收', value: formatMoney(totals.paid)},
    {label: '成功退款', value: formatMoney(totals.refunded), accent: 'text-brand-deep'},
    {
      label: '待完成退款',
      value: formatMoney(totals.pending),
      accent: totals.pending > 0 ? 'text-amberwarm' : undefined,
    },
    {
      label: '退款失败',
      value: formatMoney(totals.failed),
      accent: totals.failed > 0 ? 'text-crimson' : undefined,
    },
    {label: '资金净额', value: formatMoney(totals.net), accent: 'text-sage'},
  ];

  return (
    <div className="space-y-6">
      <section className="editorial-card p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-brand-soft text-brand flex items-center justify-center">
              <BarChart3 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-ink">订单与模拟资金汇总</h2>
              <p className="text-xs text-ink-muted">时间区间包含起点、排除终点（北京时间）</p>
            </div>
          </div>
        </div>

        <form
          onSubmit={submitStat}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
        >
          <div>
            <label className="block text-[11px] font-medium text-ink-muted mb-1">店铺</label>
            <select
              className="editorial-input h-9 text-xs"
              value={statDraft.shop}
              onChange={(e) => setStatDraft((d) => ({...d, shop: e.target.value}))}
            >
              <option value="">全部店铺</option>
              {shops.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-ink-muted mb-1">
              起始时间（北京时间）
            </label>
            <input
              type="datetime-local"
              className="editorial-input h-9 text-xs tabular"
              value={statDraft.from}
              onChange={(e) => setStatDraft((d) => ({...d, from: e.target.value}))}
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-ink-muted mb-1">
              截止时间（不含）
            </label>
            <input
              type="datetime-local"
              className="editorial-input h-9 text-xs tabular"
              value={statDraft.until}
              onChange={(e) => setStatDraft((d) => ({...d, until: e.target.value}))}
            />
          </div>
          <div className="flex gap-2">
            <button type="submit" className="btn-primary h-9 flex-1">
              查询统计
            </button>
            {(statApplied.shop || statApplied.from || statApplied.until) && (
              <button
                type="button"
                onClick={() => {
                  setStatDraft(EMPTY_STAT);
                  setStatApplied(EMPTY_STAT);
                }}
                className="btn-ghost h-9"
              >
                重置
              </button>
            )}
          </div>
        </form>

        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3">
          {kpis.map((item) => (
            <div
              key={item.label}
              className="rounded-2xl bg-canvas border border-stone-subtle p-3.5"
            >
              <div className="text-[11px] font-medium text-ink-muted">{item.label}</div>
              <div
                className={`mt-1.5 text-lg font-bold tabular tracking-tight ${item.accent ?? 'text-ink'}`}
              >
                {item.value}
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2">
          <div className="lg:col-span-7 rounded-2xl bg-canvas border border-stone-subtle p-4">
            <OrderStatusChart groups={groups} />
          </div>
          <div className="lg:col-span-5 rounded-2xl bg-canvas border border-stone-subtle p-4 flex flex-col justify-center">
            <FundBreakdownBar
              paid={totals.paid}
              refunded={totals.refunded}
              pending={totals.pending}
              failed={totals.failed}
              net={totals.net}
            />
          </div>
        </div>
      </section>

      <section className="editorial-card overflow-hidden">
        <div className="p-5 border-b border-stone-subtle space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-parchment text-ink-secondary flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-ink">操作审计日志</h2>
              <p className="text-xs text-ink-muted">记录关键业务操作、状态跃迁、结果与请求号</p>
            </div>
          </div>

          <form
            onSubmit={submitLogs}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
          >
            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">操作者 ID</label>
              <input
                type="number"
                min={0}
                className="editorial-input h-9 text-xs tabular"
                value={logDraft.operator}
                onChange={(e) => setLogDraft((d) => ({...d, operator: e.target.value}))}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">订单 ID</label>
              <input
                type="number"
                min={0}
                className="editorial-input h-9 text-xs tabular"
                value={logDraft.order}
                onChange={(e) => setLogDraft((d) => ({...d, order: e.target.value}))}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">动作代码</label>
              <input
                type="text"
                list="audit-action-options"
                className="editorial-input h-9 text-xs font-mono"
                placeholder="如 ACCEPT"
                value={logDraft.action}
                onChange={(e) => setLogDraft((d) => ({...d, action: e.target.value}))}
              />
              <datalist id="audit-action-options">
                {ACTION_SUGGESTIONS.map((code) => (
                  <option key={code} value={code}>
                    {labelOf(code)}
                  </option>
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">
                起始（北京时间）
              </label>
              <input
                type="datetime-local"
                className="editorial-input h-9 text-xs tabular"
                value={logDraft.from}
                onChange={(e) => setLogDraft((d) => ({...d, from: e.target.value}))}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">
                截止（不含）
              </label>
              <input
                type="datetime-local"
                className="editorial-input h-9 text-xs tabular"
                value={logDraft.until}
                onChange={(e) => setLogDraft((d) => ({...d, until: e.target.value}))}
              />
            </div>
            <div className="flex gap-2">
              <button type="submit" className="btn-primary h-9 flex-1">
                查询日志
              </button>
              {(logApplied.operator ||
                logApplied.order ||
                logApplied.action ||
                logApplied.from ||
                logApplied.until) && (
                <button
                  type="button"
                  onClick={() => {
                    setLogDraft(EMPTY_LOG);
                    setLogApplied(EMPTY_LOG);
                  }}
                  className="btn-ghost h-9 px-2.5"
                >
                  重置
                </button>
              )}
            </div>
          </form>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-canvas text-ink-muted">
              <tr>
                <th className="text-left font-medium px-4 py-3 whitespace-nowrap">服务器时间</th>
                <th className="text-left font-medium px-3 py-3 whitespace-nowrap">操作者</th>
                <th className="text-left font-medium px-3 py-3 whitespace-nowrap">目标</th>
                <th className="text-left font-medium px-3 py-3 whitespace-nowrap">动作</th>
                <th className="text-left font-medium px-3 py-3 whitespace-nowrap">状态变化</th>
                <th className="text-left font-medium px-3 py-3">结果 / 说明</th>
                <th className="text-left font-medium px-4 py-3">请求号</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-subtle">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-ink-muted">
                    当前条件下没有审计记录
                  </td>
                </tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id} className="hover:bg-canvas/60 transition-colors">
                    <td className="px-4 py-3 whitespace-nowrap tabular text-ink-secondary">
                      {formatDateTime(l.at_time)}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-ink">
                      {labelOf(l.role)}{' '}
                      {l.operator_id !== null && (
                        <span className="font-mono text-ink-muted">#{l.operator_id}</span>
                      )}
                    </td>
                    <td className="px-3 py-3 font-mono text-ink-secondary whitespace-nowrap">
                      {l.target}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span className="font-medium text-ink">{labelOf(l.action)}</span>
                      <span className="ml-1 font-mono text-[10px] text-ink-muted">{l.action}</span>
                    </td>
                    <td
                      className="px-3 py-3 text-ink-secondary max-w-[220px] truncate"
                      title={`${l.before_state || '—'} → ${l.after_state || '—'}`}
                    >
                      {l.before_state ? labelOf(l.before_state) : '—'} →{' '}
                      {l.after_state ? labelOf(l.after_state) : '—'}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <StatusBadge code={l.result} dot={false} />
                        {l.reason && (
                          <span className="text-ink-secondary break-words max-w-[220px]">
                            {l.reason}
                          </span>
                        )}
                      </div>
                    </td>
                    <td
                      className="px-4 py-3 font-mono text-[11px] text-ink-muted max-w-[160px] truncate"
                      title={l.request_no}
                    >
                      {l.request_no || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {(logApplied.offset > 0 || logs.length === 50) && (
          <div className="px-5 py-3 bg-canvas border-t border-stone-subtle flex items-center justify-between">
            <span className="text-xs text-ink-muted tabular">
              第 {Math.floor(logApplied.offset / 50) + 1} 页 · 当前 {logs.length} 条
            </span>
            <div className="flex items-center gap-2">
              {logApplied.offset > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setLogApplied((f) => ({...f, offset: Math.max(0, f.offset - 50)}))
                  }
                  className="btn-secondary btn-sm"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>上一页</span>
                </button>
              )}
              {logs.length === 50 && (
                <button
                  type="button"
                  onClick={() => setLogApplied((f) => ({...f, offset: f.offset + 50}))}
                  className="btn-secondary btn-sm"
                >
                  <span>下一页</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
