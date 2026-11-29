import {
  ArrowLeft,
  Bike,
  CreditCard,
  MapPin,
  Receipt,
  RefreshCw,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import {useCallback, useMemo, useState} from 'react';
import {Countdown} from '../components/Countdown';
import {PageSkeleton} from '../components/EmptyState';
import {OrderStepper} from '../components/OrderStepper';
import {StatusBadge} from '../components/StatusBadge';
import {Timeline} from '../components/Timeline';
import {useAuth} from '../context/AuthContext';
import {useDialog} from '../context/DialogContext';
import {useToast} from '../context/ToastContext';
import {useAsyncResource} from '../hooks/useAsyncResource';
import {api} from '../lib/api';
import {formatDateTime, formatMoney} from '../lib/format';
import {
  normalizeAdminUser,
  normalizeOrderDetail,
  type RawAdminUser,
  type RawOrderDetail,
} from '../lib/normalizers';
import {executeOrderAction} from '../lib/orderActions';
import type {AdminUser, OrderAction, OrderDetail, OrderListView} from '../types/api';

interface DetailPayload {
  order: OrderDetail;
  users: AdminUser[];
}

export function OrderDetailPage({
  view,
  orderId,
  refreshSignal,
  onGo,
  onBusyChange,
}: {
  view: OrderListView;
  orderId: string;
  refreshSignal: number;
  onGo: (route: string) => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const {actor} = useAuth();
  const {notify} = useToast();
  const dialogs = useDialog();

  const [selectedRiderId, setSelectedRiderId] = useState<string>('');
  const [acting, setActing] = useState(false);
  const [deadlineExpired, setDeadlineExpired] = useState(false);

  const {data, initialLoading, error: loadError, reload} = useAsyncResource<DetailPayload>(
    async (signal) => {
      const [rawDetail, rawUsers] = await Promise.all([
        api<RawOrderDetail>('/orders/' + encodeURIComponent(orderId), 'GET', undefined, {signal}),
        actor?.role === 'ADMIN'
          ? api<RawAdminUser[]>('/admin/users', 'GET', undefined, {signal})
          : Promise.resolve<RawAdminUser[]>([]),
      ]);
      return {
        order: normalizeOrderDetail(rawDetail),
        users: rawUsers.map(normalizeAdminUser),
      };
    },
    [orderId, actor?.role, refreshSignal],
    {
      errorMessage: '读取订单详情失败',
      silentError: true,
      onBusyChange,
      onSuccess: ({order, users}) => {
        setDeadlineExpired(Date.now() >= order.deadline);
        if (actor?.role === 'ADMIN') {
          const activeRiders = users.filter((u) => u.role === 'RIDER' && u.enabled);
          setSelectedRiderId((prev) =>
            prev && activeRiders.some((r) => String(r.id) === prev)
              ? prev
              : activeRiders[0]
                ? String(activeRiders[0].id)
                : '',
          );
        }
      },
    },
  );

  const order = data?.order ?? null;
  const users = data?.users ?? [];

  const enabledRiders = useMemo(
    () => users.filter((u) => u.role === 'RIDER' && u.enabled),
    [users],
  );

  const handleCountdownExpire = useCallback(() => {
    setDeadlineExpired(true);
    void reload();
  }, [reload]);

  const runAction = async (action: OrderAction, extra?: {riderId?: number | null}) => {
    if (!actor || !order || acting) return;
    setActing(true);
    try {
      const done = await executeOrderAction({
        actorId: actor.id,
        orderId: order.id,
        version: order.version,
        action,
        extra,
        dialogs,
      });
      if (done) {
        notify('订单状态已更新', 'success');
        await reload();
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : '操作失败', 'error');
      await reload();
    } finally {
      setActing(false);
    }
  };

  if (initialLoading) return <PageSkeleton cards={2} />;

  if (loadError || !order) {
    return (
      <div className="space-y-4">
        <button type="button" onClick={() => onGo(view)} className="btn-secondary btn-sm">
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>返回订单列表</span>
        </button>
        <div className="editorial-card p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-crimson">{loadError || '未找到订单'}</p>
          <button type="button" onClick={() => void reload()} className="btn-primary btn-sm">
            重试读取
          </button>
        </div>
      </div>
    );
  }

  const role = actor?.role;
  const s = order.status;
  const hasPendingCancel = order.requests.some((r) => r.status === 'PENDING');

  return (
    <div className="space-y-5">
      {/* Top Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={() => onGo(view)} className="btn-secondary btn-sm">
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>返回列表</span>
        </button>
        <span className="text-xs text-ink-muted font-mono">
          订单 #{order.id} · 版本 v{order.version}
        </span>
      </div>

      {/* Hero Order Summary & Stepper */}
      <section className="editorial-card p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-serif text-xl font-bold text-ink">{order.shop_name}</h2>
              <StatusBadge code={order.status} />
              {order.refund_status && <StatusBadge code={order.refund_status} refund />}
              {s === 'WAITING' && (
                <Countdown deadline={order.deadline} onExpire={handleCountdownExpire} />
              )}
            </div>
            <p className="text-xs text-ink-muted font-mono break-all">订单号：{order.order_no}</p>
            <p className="text-xs text-ink-secondary tabular">
              下单时间：{formatDateTime(order.created_at)}
              {s === 'WAITING' && ` · 接单截止：${formatDateTime(order.deadline)}`}
            </p>
          </div>

          <div className="text-left sm:text-right">
            <div className="text-xs text-ink-muted">订单总额</div>
            <div className="text-2xl font-bold text-brand-deep tabular">
              {formatMoney(order.total)}
            </div>
          </div>
        </div>

        <OrderStepper status={order.status} reason={order.reason} />
      </section>

      {/* Main 2-Column Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 space-y-5">
          {/* Delivery Contact */}
          <section className="editorial-card p-5 space-y-2.5">
            <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
              <MapPin className="w-4 h-4 text-brand" />
              <span>收货信息</span>
            </h3>
            <div className="text-sm text-ink font-medium">
              {order.contact} · <span className="tabular font-normal">{order.phone}</span>
            </div>
            <p className="text-sm text-ink-secondary leading-relaxed">{order.address}</p>
          </section>

          {/* Items Receipt Table */}
          <section className="editorial-card overflow-hidden">
            <div className="px-5 py-4 border-b border-stone-subtle flex items-center gap-2">
              <Receipt className="w-4 h-4 text-brand" />
              <h3 className="text-sm font-semibold text-ink">成交菜品明细</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-canvas text-xs text-ink-muted">
                  <tr>
                    <th className="text-left font-medium px-5 py-2.5">菜品</th>
                    <th className="text-right font-medium px-4 py-2.5">单价</th>
                    <th className="text-right font-medium px-4 py-2.5">数量</th>
                    <th className="text-right font-medium px-5 py-2.5">小计</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-subtle">
                  {order.items.map((item) => (
                    <tr key={item.id ?? item.dish_id}>
                      <td className="px-5 py-3 font-medium text-ink">{item.name}</td>
                      <td className="px-4 py-3 text-right text-ink-secondary tabular">
                        {formatMoney(item.price)}
                      </td>
                      <td className="px-4 py-3 text-right text-ink-secondary tabular">
                        × {item.quantity}
                      </td>
                      <td className="px-5 py-3 text-right font-semibold text-ink tabular">
                        {formatMoney(item.price * item.quantity)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-5 py-3.5 bg-canvas border-t border-stone-subtle flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary tabular">
              <span>
                商品 {formatMoney(order.items_total)} + 配送费 {formatMoney(order.fee)}
              </span>
              <span className="text-sm font-bold text-ink">合计 {formatMoney(order.total)}</span>
            </div>
          </section>

          {/* Payment & Refund Ledger */}
          <section className="editorial-card p-5 space-y-3">
            <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-brand" />
              <span>模拟资金凭证</span>
            </h3>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-canvas border border-stone-subtle p-3">
                <dt className="text-ink-muted">模拟付款号</dt>
                <dd className="mt-1 font-mono text-ink break-all">{order.pay_no}</dd>
              </div>
              {order.refund_no ? (
                <div className="rounded-xl bg-canvas border border-stone-subtle p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-ink-muted">全额模拟退款（{formatMoney(order.total)}）</dt>
                    <StatusBadge code={order.refund_status} refund />
                  </div>
                  <dd className="font-mono text-ink break-all">{order.refund_no}</dd>
                  {order.refund_reason && (
                    <p className="text-crimson pt-1">{order.refund_reason}</p>
                  )}
                </div>
              ) : (
                <div className="rounded-xl bg-canvas border border-stone-subtle p-3 flex items-center text-ink-muted">
                  暂无退款记录
                </div>
              )}
            </dl>
          </section>

          {/* Cancel Requests */}
          {order.requests.length > 0 && (
            <section className="editorial-card p-5 space-y-3">
              <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amberwarm" />
                <span>取消申请记录</span>
              </h3>
              <div className="space-y-2.5">
                {order.requests.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-xl bg-canvas border border-stone-subtle p-3.5 text-sm space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge code={r.status} />
                      <span className="text-xs text-ink-muted tabular">
                        {formatDateTime(r.created_at)}
                      </span>
                    </div>
                    <p className="text-xs text-ink pt-1">申请原因：{r.reason}</p>
                    {r.reply && <p className="text-xs text-ink-secondary">商家回复：{r.reply}</p>}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Right Column: Action Workbench, Delivery Tasks, Timeline */}
        <div className="lg:col-span-5 space-y-5">
          <section className="editorial-card p-5 space-y-4">
            <h3 className="text-sm font-semibold text-ink">订单操作台</h3>

            {role === 'CUSTOMER' && (
              <div className="flex flex-wrap gap-2.5">
                {s === 'WAITING' && (
                  <button
                    type="button"
                    disabled={acting}
                    onClick={() => void runAction('CANCEL')}
                    className="btn-danger"
                  >
                    直接取消订单
                  </button>
                )}
                {s === 'ACCEPTED' && !hasPendingCancel && (
                  <button
                    type="button"
                    disabled={acting}
                    onClick={() => void runAction('REQUEST_CANCEL')}
                    className="btn-secondary"
                  >
                    申请取消订单
                  </button>
                )}
                {s === 'DELIVERED' && (
                  <button
                    type="button"
                    disabled={acting}
                    onClick={() => void runAction('CONFIRM')}
                    className="btn-primary"
                  >
                    确认收货
                  </button>
                )}
                {s !== 'WAITING' && !(s === 'ACCEPTED' && !hasPendingCancel) && s !== 'DELIVERED' && (
                  <p className="text-xs text-ink-muted">当前状态下无需顾客操作。</p>
                )}
              </div>
            )}

            {role === 'MERCHANT' && (
              <div className="flex flex-wrap gap-2.5">
                {s === 'WAITING' && (
                  <>
                    {!deadlineExpired && (
                      <button
                        type="button"
                        disabled={acting}
                        onClick={() => void runAction('ACCEPT')}
                        className="btn-primary"
                      >
                        立即接单
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={acting}
                      onClick={() => void runAction('REJECT')}
                      className="btn-danger"
                    >
                      拒单
                    </button>
                  </>
                )}
                {s === 'ACCEPTED' && (
                  <>
                    <button
                      type="button"
                      disabled={acting}
                      onClick={() => void runAction('COOK')}
                      className="btn-primary"
                    >
                      开始制作
                    </button>
                    {hasPendingCancel && (
                      <>
                        <button
                          type="button"
                          disabled={acting}
                          onClick={() => void runAction('APPROVE')}
                          className="btn-danger"
                        >
                          同意取消
                        </button>
                        <button
                          type="button"
                          disabled={acting}
                          onClick={() => void runAction('DECLINE')}
                          className="btn-secondary"
                        >
                          驳回取消申请
                        </button>
                      </>
                    )}
                  </>
                )}
                {s === 'COOKING' && (
                  <button
                    type="button"
                    disabled={acting}
                    onClick={() => void runAction('READY')}
                    className="btn-primary"
                  >
                    备餐完成
                  </button>
                )}
                {!['WAITING', 'ACCEPTED', 'COOKING'].includes(s) && (
                  <p className="text-xs text-ink-muted">当前订单已流转至后续环节或终态。</p>
                )}
              </div>
            )}

            {role === 'ADMIN' && (
              <div className="space-y-3">
                {s === 'READY' && (
                  <div className="rounded-xl bg-canvas border border-stone-subtle p-3.5 space-y-2.5">
                    <label className="text-xs font-medium text-ink-secondary flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5 text-brand" />
                      <span>指派 / 改派配送员</span>
                    </label>
                    {enabledRiders.length === 0 ? (
                      <p className="text-xs text-crimson">
                        当前没有启用状态的配送员，请先在「账号与店铺」开通或启用骑手账号。
                      </p>
                    ) : (
                      <div className="flex gap-2">
                        <select
                          className="editorial-input h-9 text-sm flex-1"
                          value={selectedRiderId}
                          onChange={(e) => setSelectedRiderId(e.target.value)}
                        >
                          {enabledRiders.map((r) => (
                            <option key={r.id} value={String(r.id)}>
                              {r.account}（ID #{r.id}）
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={acting || !selectedRiderId}
                          onClick={() =>
                            void runAction('ASSIGN', {riderId: Number(selectedRiderId)})
                          }
                          className="btn-primary shrink-0"
                        >
                          分配 / 改派
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap gap-2.5">
                  {s === 'EXCEPTION' && (
                    <button
                      type="button"
                      disabled={acting}
                      onClick={() => void runAction('RESTORE')}
                      className="btn-primary"
                    >
                      恢复待配送
                    </button>
                  )}
                  {['READY', 'EXCEPTION', 'COOKING', 'DELIVERING'].includes(s) && (
                    <button
                      type="button"
                      disabled={acting}
                      onClick={() => void runAction('ABORT')}
                      className="btn-danger"
                    >
                      终止履约并退款
                    </button>
                  )}
                  {order.refund_status === 'FAILED' && (
                    <button
                      type="button"
                      disabled={acting}
                      onClick={() => void runAction('RETRY_REFUND')}
                      className="btn-soft"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>沿用原退款号重试</span>
                    </button>
                  )}
                </div>

                {s !== 'READY' &&
                  s !== 'EXCEPTION' &&
                  !['COOKING', 'DELIVERING'].includes(s) &&
                  order.refund_status !== 'FAILED' && (
                    <p className="text-xs text-ink-muted">当前状态无需平台介入操作。</p>
                  )}
              </div>
            )}
          </section>

          {order.tasks.length > 0 && (
            <section className="editorial-card p-5 space-y-3">
              <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
                <Bike className="w-4 h-4 text-brand" />
                <span>配送任务记录 ({order.tasks.length})</span>
              </h3>
              <div className="space-y-2.5">
                {order.tasks.map((t) => (
                  <div
                    key={t.id}
                    className="rounded-xl bg-canvas border border-stone-subtle p-3.5 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-ink">骑手：{t.rider}</span>
                      <StatusBadge code={t.status} />
                    </div>
                    <div className="text-ink-muted tabular space-y-0.5">
                      <div>指派时间：{formatDateTime(t.assigned_at)}</div>
                      {t.picked_at && <div>取餐时间：{formatDateTime(t.picked_at)}</div>}
                      {t.ended_at && <div>结束时间：{formatDateTime(t.ended_at)}</div>}
                    </div>
                    {t.reason && (
                      <p className="text-crimson bg-crimson-soft/60 rounded-lg px-2.5 py-1">
                        {t.reason}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="editorial-card p-5 space-y-4">
            <h3 className="text-sm font-semibold text-ink">履约时间线</h3>
            <Timeline events={order.events} />
          </section>
        </div>
      </div>
    </div>
  );
}
