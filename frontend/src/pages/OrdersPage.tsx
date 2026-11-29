import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Filter,
  Search,
} from 'lucide-react';
import {useCallback, useState, type FormEvent} from 'react';
import {Countdown} from '../components/Countdown';
import {EmptyState, PageSkeleton} from '../components/EmptyState';
import {StatusBadge} from '../components/StatusBadge';
import {useAuth} from '../context/AuthContext';
import {useDialog} from '../context/DialogContext';
import {useToast} from '../context/ToastContext';
import {useAsyncResource} from '../hooks/useAsyncResource';
import {api, qs} from '../lib/api';
import {
  formatDateTime,
  formatMoney,
  labelOf,
  ORDER_STATES,
  parseBeijingInputToMs,
  parseYuanToCents,
} from '../lib/format';
import {normalizeOrderSummary, type RawOrderSummary} from '../lib/normalizers';
import {executeOrderAction} from '../lib/orderActions';
import type {OrderAction, OrderListView, OrderStatus, OrderSummary, Shop} from '../types/api';

interface OrderFilterState {
  shop: string;
  number: string;
  status: string;
  minYuan: string;
  maxYuan: string;
  from: string;
  until: string;
  offset: number;
}

const EMPTY_FILTER: OrderFilterState = {
  shop: '',
  number: '',
  status: '',
  minYuan: '',
  maxYuan: '',
  from: '',
  until: '',
  offset: 0,
};

const BOARD_GROUPS: {key: string; title: string; statuses: OrderStatus[]; accent: string}[] = [
  {key: 'waiting', title: '待接单', statuses: ['WAITING'], accent: 'border-t-amberwarm'},
  {key: 'accepted', title: '已接单', statuses: ['ACCEPTED'], accent: 'border-t-brand'},
  {key: 'cooking', title: '制作中', statuses: ['COOKING'], accent: 'border-t-amberwarm'},
  {key: 'ready', title: '待配送', statuses: ['READY'], accent: 'border-t-slateinfo'},
  {
    key: 'transit',
    title: '配送中 / 异常',
    statuses: ['DELIVERING', 'EXCEPTION'],
    accent: 'border-t-slateinfo',
  },
  {
    key: 'done',
    title: '已送达 / 完结',
    statuses: ['DELIVERED', 'COMPLETED', 'CANCELLED'],
    accent: 'border-t-sage',
  },
];

interface OrdersPayload {
  shops: Shop[];
  orders: OrderSummary[];
}

export function OrdersPage({
  view,
  refreshSignal,
  onGo,
  onBusyChange,
}: {
  view: OrderListView;
  refreshSignal: number;
  onGo: (route: string) => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const {actor} = useAuth();
  const {notify} = useToast();
  const dialogs = useDialog();

  const [draft, setDraft] = useState<OrderFilterState>(EMPTY_FILTER);
  const [applied, setApplied] = useState<OrderFilterState>(EMPTY_FILTER);
  const [showFilters, setShowFilters] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<number | null>(null);
  const [expiredIds, setExpiredIds] = useState<Set<number>>(() => new Set());

  const {data, initialLoading, reload} = useAsyncResource<OrdersPayload>(
    async (signal) => {
      const query = qs({
        shop: applied.shop,
        number: applied.number.trim(),
        status: applied.status,
        min: applied.minYuan.trim() ? parseYuanToCents(applied.minYuan) : undefined,
        max: applied.maxYuan.trim() ? parseYuanToCents(applied.maxYuan) : undefined,
        from: parseBeijingInputToMs(applied.from),
        until: parseBeijingInputToMs(applied.until),
        offset: applied.offset > 0 ? applied.offset : undefined,
      });
      const [shops, rawOrders] = await Promise.all([
        api<Shop[]>('/shops', 'GET', undefined, {signal}),
        api<RawOrderSummary[]>('/orders' + (query ? '?' + query : ''), 'GET', undefined, {signal}),
      ]);
      return {shops, orders: rawOrders.map(normalizeOrderSummary)};
    },
    [applied, refreshSignal],
    {
      errorMessage: '加载订单列表失败',
      onBusyChange,
      onSuccess: () => setExpiredIds(new Set()),
    },
  );

  const shops = data?.shops ?? [];
  const rows = data?.orders ?? [];

  const markExpired = useCallback((orderId: number) => {
    setExpiredIds((prev) => {
      if (prev.has(orderId)) return prev;
      const next = new Set(prev);
      next.add(orderId);
      return next;
    });
  }, []);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    if (draft.minYuan.trim() && parseYuanToCents(draft.minYuan) === null) {
      notify('最低金额格式有误（元）', 'warning');
      return;
    }
    if (draft.maxYuan.trim() && parseYuanToCents(draft.maxYuan) === null) {
      notify('最高金额格式有误（元）', 'warning');
      return;
    }
    const min = draft.minYuan.trim() ? parseYuanToCents(draft.minYuan) : null;
    const max = draft.maxYuan.trim() ? parseYuanToCents(draft.maxYuan) : null;
    if (min !== null && max !== null && min > max) {
      notify('最低金额不能高于最高金额', 'warning');
      return;
    }
    const fromMs = parseBeijingInputToMs(draft.from);
    const untilMs = parseBeijingInputToMs(draft.until);
    if (fromMs !== undefined && untilMs !== undefined && fromMs >= untilMs) {
      notify('起始时间必须早于截止时间', 'warning');
      return;
    }
    setApplied({...draft, offset: 0});
  };

  const applyImmediateField = (patch: Partial<Pick<OrderFilterState, 'status' | 'shop'>>) => {
    setDraft((d) => ({...d, ...patch, offset: 0}));
    setApplied((prev) => ({...prev, ...patch, offset: 0}));
  };

  const resetFilter = () => {
    setDraft(EMPTY_FILTER);
    setApplied(EMPTY_FILTER);
  };

  const quickMerchantAction = async (order: OrderSummary, action: OrderAction) => {
    if (!actor || busyOrderId !== null) return;
    setBusyOrderId(order.id);
    try {
      const done = await executeOrderAction({
        actorId: actor.id,
        orderId: order.id,
        version: order.version,
        action,
        dialogs,
      });
      if (done) {
        notify(
          `订单 #${order.id} 已执行「${action === 'READY' ? '备餐完成' : labelOf(action)}」`,
          'success',
        );
        await reload();
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : '操作失败', 'error');
      await reload();
    } finally {
      setBusyOrderId(null);
    }
  };

  const hasFilters = Boolean(
    applied.shop ||
      applied.number ||
      applied.status ||
      applied.minYuan ||
      applied.maxYuan ||
      applied.from ||
      applied.until,
  );

  if (initialLoading) return <PageSkeleton cards={3} />;

  const renderOrderCard = (o: OrderSummary, compact = false) => {
    const busy = busyOrderId === o.id;
    const isExpired = expiredIds.has(o.id) || Date.now() >= o.deadline;
    const canAccept = view === 'board' && o.status === 'WAITING' && !isExpired;
    const canCook = view === 'board' && o.status === 'ACCEPTED';
    const canReady = view === 'board' && o.status === 'COOKING';

    return (
      <article
        key={o.id}
        className={`editorial-card p-4 flex flex-col justify-between gap-3 transition-all hover:border-stone-hover hover:shadow-lift ${
          o.pending_cancel ? 'ring-1 ring-amberwarm-border' : ''
        }`}
      >
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono text-ink-muted">#{o.id}</span>
                <h3 className="text-sm font-semibold text-ink truncate">{o.shop_name}</h3>
              </div>
              <p className="text-[11px] font-mono text-ink-muted truncate mt-0.5">{o.order_no}</p>
            </div>
            <StatusBadge code={o.status} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-base font-bold text-ink tabular">{formatMoney(o.total)}</span>
            <span className="text-xs text-ink-muted tabular">{formatDateTime(o.created_at)}</span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {o.status === 'WAITING' && (
              <Countdown
                deadline={o.deadline}
                compact={compact}
                onExpire={() => markExpired(o.id)}
              />
            )}
            {o.refund_status && <StatusBadge code={o.refund_status} refund />}
            {o.pending_cancel && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amberwarm-soft text-amberwarm border border-amberwarm-border px-2.5 py-0.5 text-xs font-medium">
                <AlertCircle className="w-3 h-3" />
                取消申请待审
              </span>
            )}
          </div>
        </div>

        <div className="pt-2.5 border-t border-stone-subtle flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {canAccept && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void quickMerchantAction(o, 'ACCEPT')}
                className="btn-primary btn-sm"
              >
                接单
              </button>
            )}
            {canCook && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void quickMerchantAction(o, 'COOK')}
                className="btn-primary btn-sm"
              >
                开始制作
              </button>
            )}
            {canReady && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void quickMerchantAction(o, 'READY')}
                className="btn-primary btn-sm"
              >
                备餐完成
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => onGo(`${view}/${o.id}`)}
            className="btn-soft btn-sm ml-auto"
          >
            查看与处理
          </button>
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-5">
      <section className="editorial-card p-4 space-y-3">
        <form onSubmit={handleSearch} className="space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                className="editorial-input pl-9"
                placeholder="按精确订单号查询…"
                value={draft.number}
                onChange={(e) => setDraft((d) => ({...d, number: e.target.value}))}
              />
            </div>

            <select
              className="editorial-input w-auto min-w-[140px]"
              value={draft.status}
              onChange={(e) => applyImmediateField({status: e.target.value})}
            >
              <option value="">全部状态</option>
              {ORDER_STATES.map((s) => (
                <option key={s} value={s}>
                  {labelOf(s)}
                </option>
              ))}
            </select>

            {shops.length > 1 && (
              <select
                className="editorial-input w-auto min-w-[140px]"
                value={draft.shop}
                onChange={(e) => applyImmediateField({shop: e.target.value})}
              >
                <option value="">全部店铺</option>
                {shops.map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className={`btn-secondary ${showFilters ? 'border-brand text-brand-deep bg-brand-soft/40' : ''}`}
            >
              <Filter className="w-3.5 h-3.5" />
              <span>更多筛选</span>
            </button>

            <button type="submit" className="btn-primary">
              查询
            </button>

            {hasFilters && (
              <button type="button" onClick={resetFilter} className="btn-ghost">
                重置
              </button>
            )}
          </div>

          {showFilters && (
            <div className="pt-3 border-t border-stone-subtle grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-ink-muted mb-1">
                  最低金额（元）
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  className="editorial-input h-9 text-xs tabular"
                  placeholder="0.00"
                  value={draft.minYuan}
                  onChange={(e) => setDraft((d) => ({...d, minYuan: e.target.value}))}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-ink-muted mb-1">
                  最高金额（元）
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  className="editorial-input h-9 text-xs tabular"
                  placeholder="999.00"
                  value={draft.maxYuan}
                  onChange={(e) => setDraft((d) => ({...d, maxYuan: e.target.value}))}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-ink-muted mb-1">
                  起始时间（北京时间）
                </label>
                <input
                  type="datetime-local"
                  className="editorial-input h-9 text-xs tabular"
                  value={draft.from}
                  onChange={(e) => setDraft((d) => ({...d, from: e.target.value}))}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-ink-muted mb-1">
                  截止时间（不含）
                </label>
                <input
                  type="datetime-local"
                  className="editorial-input h-9 text-xs tabular"
                  value={draft.until}
                  onChange={(e) => setDraft((d) => ({...d, until: e.target.value}))}
                />
              </div>
            </div>
          )}
        </form>
      </section>

      {rows.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="w-5 h-5" />}
          title="当前条件下没有订单"
          description={hasFilters ? '可以放宽筛选条件后再查询。' : '新订单产生后将显示在这里。'}
          action={
            hasFilters ? (
              <button type="button" onClick={resetFilter} className="btn-secondary btn-sm">
                清空筛选
              </button>
            ) : undefined
          }
        />
      ) : view === 'board' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
          {BOARD_GROUPS.filter((g) => rows.some((o) => g.statuses.includes(o.status))).map(
            (group) => {
              const items = rows.filter((o) => group.statuses.includes(o.status));
              return (
                <section
                  key={group.key}
                  className={`rounded-2xl bg-parchment/70 border border-stone-line border-t-4 ${group.accent} p-3.5 space-y-3`}
                >
                  <div className="flex items-center justify-between px-1">
                    <h2 className="text-sm font-semibold text-ink">{group.title}</h2>
                    <span className="rounded-full bg-white border border-stone-line px-2 py-0.5 text-xs font-semibold text-ink-secondary tabular">
                      {items.length}
                    </span>
                  </div>
                  <div className="space-y-3">{items.map((o) => renderOrderCard(o, true))}</div>
                </section>
              );
            },
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {rows.map((o) => renderOrderCard(o))}
        </div>
      )}

      {(applied.offset > 0 || rows.length === 50) && (
        <div className="flex items-center justify-between pt-2">
          <span className="text-xs text-ink-muted tabular">
            第 {Math.floor(applied.offset / 50) + 1} 页 · 当前展示 {rows.length} 条
          </span>
          <div className="flex items-center gap-2">
            {applied.offset > 0 && (
              <button
                type="button"
                onClick={() => setApplied((f) => ({...f, offset: Math.max(0, f.offset - 50)}))}
                className="btn-secondary btn-sm"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>上一页</span>
              </button>
            )}
            {rows.length === 50 && (
              <button
                type="button"
                onClick={() => setApplied((f) => ({...f, offset: f.offset + 50}))}
                className="btn-secondary btn-sm"
              >
                <span>下一页</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
