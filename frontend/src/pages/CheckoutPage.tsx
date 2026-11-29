import {AlertTriangle, ArrowRight, Minus, Plus, RefreshCw, ShoppingBag, Trash2} from 'lucide-react';
import {useMemo, useState} from 'react';
import {AddressModal} from '../components/checkout/AddressModal';
import {AddressSection} from '../components/checkout/AddressSection';
import {RequoteModal} from '../components/checkout/RequoteModal';
import {EmptyState, PageSkeleton} from '../components/EmptyState';
import {useAuth} from '../context/AuthContext';
import {useCart} from '../context/CartContext';
import {useDialog} from '../context/DialogContext';
import {useToast} from '../context/ToastContext';
import {useAsyncResource} from '../hooks/useAsyncResource';
import {api, ApiError} from '../lib/api';
import {formatMoney, shopCoversRegion} from '../lib/format';
import {
  clearPendingCheckout,
  readPendingCheckout,
  safeUuid,
  savePendingCheckout,
} from '../lib/idempotency';
import {isRequotePayload} from '../lib/normalizers';
import type {
  Address,
  CartItem,
  CheckoutCommand,
  CheckoutResult,
  RequotePayload,
  SimilarOrder,
} from '../types/api';

interface CheckoutPayload {
  addresses: Address[];
  similar: SimilarOrder[];
  cart: CartItem[];
}

export function CheckoutPage({
  refreshSignal,
  onGo,
  onBusyChange,
}: {
  refreshSignal: number;
  onGo: (route: string) => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const {actor} = useAuth();
  const {notify} = useToast();
  const {confirm} = useDialog();
  const {cart, cartSubtotal, cartFee, syncing, refreshCart, setDishQuantity, flushCartSync} =
    useCart();

  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [pendingCmd, setPendingCmd] = useState<CheckoutCommand | null>(() =>
    actor ? readPendingCheckout(actor.id) : null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [editingAddr, setEditingAddr] = useState<Partial<Address> | null>(null);
  const [requote, setRequote] = useState<{cmd: CheckoutCommand; quote: RequotePayload} | null>(
    null,
  );

  const {
    data: checkoutData,
    setData: setCheckoutData,
    initialLoading,
    reload,
  } = useAsyncResource<CheckoutPayload>(
    async (signal) => {
      await flushCartSync();
      const [cartRows, addrRows, similarRows] = await Promise.all([
        refreshCart(signal),
        api<Address[]>('/addresses', 'GET', undefined, {signal}),
        api<SimilarOrder[]>('/cart/similar', 'GET', undefined, {signal}),
      ]);
      return {cart: cartRows, addresses: addrRows, similar: similarRows};
    },
    [refreshSignal, actor?.id, refreshCart, flushCartSync],
    {
      errorMessage: '加载结算信息失败',
      onBusyChange,
      onSuccess: ({cart: cartRows, addresses: addrRows}) => {
        setSelectedAddressId((prev) => {
          if (prev && addrRows.some((a) => a.id === prev)) return prev;
          const areas = cartRows[0]?.areas;
          const covered = areas
            ? addrRows.find((a) => shopCoversRegion(areas, a.region))
            : undefined;
          return covered?.id ?? addrRows[0]?.id ?? null;
        });
        if (actor) {
          setPendingCmd(readPendingCheckout(actor.id));
        }
      },
    },
  );

  const addresses = checkoutData?.addresses ?? [];
  const similar = checkoutData?.similar ?? [];

  const total = cartSubtotal + cartFee;
  const currentAreas = cart[0]?.areas ?? '';
  const selectedAddress = useMemo(
    () => addresses.find((a) => a.id === selectedAddressId) ?? null,
    [addresses, selectedAddressId],
  );
  const addressCovered = Boolean(
    selectedAddress && cart.length > 0 && shopCoversRegion(currentAreas, selectedAddress.region),
  );
  const hasInvalidItem = cart.some(
    (i) => !i.shelf || i.stock < i.quantity || i.shop_status !== 'OPEN',
  );

  const blockedReason = useMemo(() => {
    if (pendingCmd) return '存在待查询的下单请求，请先查询或重试原请求';
    if (cart.length === 0) return '购物袋为空';
    if (hasInvalidItem) return '购物袋中有不可售、库存不足或店铺未营业的菜品';
    if (!selectedAddress) return '请先新增并选择收货地址';
    if (!addressCovered) return '所选地址超出店铺服务区，请更换地址';
    return null;
  }, [pendingCmd, cart.length, hasInvalidItem, selectedAddress, addressCovered]);

  const refreshSimilar = () => {
    api<SimilarOrder[]>('/cart/similar')
      .then((rows) => {
        setCheckoutData((prev) => (prev ? {...prev, similar: rows} : prev));
      })
      .catch(() => {});
  };

  const updateCartItem = (item: CartItem, qty: number) => {
    void setDishQuantity(item, qty, {onSynced: refreshSimilar});
  };

  const deleteAddress = async (addr: Address) => {
    const ok = await confirm({
      title: '删除收货地址',
      description: `确认删除「${addr.contact} · ${addr.region} ${addr.detail}」？删除后不影响历史订单。`,
      confirmLabel: '确认删除',
      danger: true,
    });
    if (!ok) return;
    try {
      await api('/addresses/' + addr.id, 'DELETE');
      notify('地址已删除', 'success');
      await reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : '删除地址失败', 'error');
    }
  };

  const finishOrder = (order: CheckoutResult) => {
    if (!actor || !order.id) return;
    clearPendingCheckout(actor.id);
    setPendingCmd(null);
    void refreshCart().catch(() => {});
    notify(`订单已创建 · ${order.order_no ?? ''}`, 'success');
    onGo('orders/' + order.id);
  };

  const submitCommand = async (cmd: CheckoutCommand) => {
    if (!actor) return;
    setSubmitting(true);
    savePendingCheckout(actor.id, cmd);
    setPendingCmd(cmd);
    try {
      const result = await api<CheckoutResult>('/orders', 'POST', cmd);
      if (result.id) {
        finishOrder(result);
      } else {
        notify('请求处理中，请稍后查询原请求结果', 'info');
        await reload();
      }
    } catch (err) {
      if (err instanceof ApiError && isRequotePayload(err.data)) {
        clearPendingCheckout(actor.id);
        setPendingCmd(null);
        setRequote({cmd, quote: err.data});
        await reload();
        return;
      }
      if (err instanceof ApiError && err.status && err.status < 500) {
        clearPendingCheckout(actor.id);
        setPendingCmd(null);
        notify(err.message, 'error');
        await reload();
        return;
      }
      notify('网络或服务异常，结果待查询，请使用原请求号查询或重试', 'warning');
      await reload();
    } finally {
      setSubmitting(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (!selectedAddress || blockedReason || submitting) return;
    if (syncing) {
      await flushCartSync();
    }
    const cmd: CheckoutCommand = {
      addressId: selectedAddress.id,
      items: cart.map((i) => ({dishId: i.id, quantity: i.quantity, price: i.price})),
      confirmedTotal: total,
      confirmedFee: cartFee,
      requestNo: safeUuid(),
    };
    await submitCommand(cmd);
  };

  const handleRecover = async (cmd: CheckoutCommand) => {
    setSubmitting(true);
    let result: CheckoutResult | null = null;
    try {
      result = await api<CheckoutResult>('/orders/requests/' + encodeURIComponent(cmd.requestNo));
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 404)) {
        notify(err instanceof Error ? err.message : '查询原请求失败', 'error');
        setSubmitting(false);
        return;
      }
    }
    if (result?.id) {
      setSubmitting(false);
      finishOrder(result);
    } else if (result?.state === 'PROCESSING') {
      notify('请求仍在处理中，请稍后再次查询', 'info');
      setSubmitting(false);
    } else {
      setSubmitting(false);
      await submitCommand(cmd);
    }
  };

  if (initialLoading) return <PageSkeleton cards={3} />;

  return (
    <div className="space-y-5">
      {/* Similar Active Order Alert */}
      {similar.length > 0 && (
        <div className="rounded-2xl bg-amberwarm-soft border border-amberwarm-border p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amberwarm shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-ink">检测到相同菜品的未完成订单</p>
              <p className="text-xs text-ink-secondary mt-0.5 font-mono">{similar[0].order_no}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onGo('orders/' + similar[0].id)}
            className="btn-secondary btn-sm"
          >
            查看该订单
          </button>
        </div>
      )}

      {/* Pending Checkout Recovery Banner */}
      {pendingCmd && (
        <div className="rounded-2xl bg-brand-soft border border-brand-border p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <RefreshCw className="w-5 h-5 text-brand shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-brand-deep">上次下单结果待确认</p>
              <p className="text-xs text-ink-secondary mt-0.5 font-mono break-all">
                请求号：{pendingCmd.requestNo}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleRecover(pendingCmd)}
            className="btn-primary btn-sm"
          >
            {submitting ? '查询中…' : '查询或重试原请求'}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 items-start">
        <div className="space-y-5 min-w-0">
          {/* Shopping Bag Details */}
          <section className="editorial-card p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-semibold text-ink">单店购物袋</h2>
                {cart.length > 0 && (
                  <p className="text-xs text-ink-secondary mt-0.5">{cart[0].shop_name}</p>
                )}
              </div>
              <button type="button" onClick={() => onGo('browse')} className="btn-ghost btn-sm">
                继续点餐
              </button>
            </div>

            {cart.length === 0 ? (
              <EmptyState
                icon={<ShoppingBag className="w-5 h-5" />}
                title="购物袋为空"
                description="去门店挑选想吃的菜品吧。"
                action={
                  <button
                    type="button"
                    onClick={() => onGo('browse')}
                    className="btn-primary btn-sm"
                  >
                    去选店点餐
                  </button>
                }
              />
            ) : (
              <ul className="divide-y divide-stone-subtle">
                {cart.map((item) => {
                  const unavailable =
                    !item.shelf || item.stock < item.quantity || item.shop_status !== 'OPEN';
                  return (
                    <li
                      key={item.id}
                      className="py-3.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-sm text-ink">{item.name}</div>
                        <div className="text-xs text-ink-muted mt-0.5 tabular">
                          单价 {formatMoney(item.price)} · 小计{' '}
                          <span className="text-ink font-medium">
                            {formatMoney(item.price * item.quantity)}
                          </span>
                        </div>
                        {unavailable && (
                          <p className="text-xs text-crimson mt-1">
                            当前不可结算（已下架、库存不足或店铺未营业），请调整份数或移除
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="inline-flex items-center gap-1 rounded-xl border border-stone-line bg-canvas p-0.5">
                          <button
                            type="button"
                            disabled={item.quantity <= 1}
                            onClick={() => updateCartItem(item, item.quantity - 1)}
                            className="w-7 h-7 rounded-lg bg-white hover:bg-parchment active:scale-95 flex items-center justify-center text-ink-secondary transition-transform disabled:opacity-35"
                            aria-label="减少份数"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-7 text-center text-sm font-semibold tabular select-none">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={item.quantity >= Math.min(99, item.stock)}
                            onClick={() => updateCartItem(item, item.quantity + 1)}
                            className="w-7 h-7 rounded-lg bg-white hover:bg-parchment active:scale-95 flex items-center justify-center text-ink-secondary transition-transform disabled:opacity-35"
                            aria-label="增加份数"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => updateCartItem(item, 0)}
                          className="btn-ghost btn-sm text-ink-muted hover:text-crimson px-2"
                          aria-label="移除菜品"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <AddressSection
            addresses={addresses}
            selectedAddressId={selectedAddressId}
            cartHasItems={cart.length > 0}
            currentAreas={currentAreas}
            onSelect={setSelectedAddressId}
            onAdd={() => setEditingAddr({})}
            onEdit={(addr) => setEditingAddr(addr)}
            onDelete={(addr) => void deleteAddress(addr)}
          />
        </div>

        {/* Right Sticky Order Confirmation Card */}
        <aside className="sticky top-24">
          <div className="editorial-card p-5 space-y-4">
            <h2 className="text-base font-semibold text-ink">确认下单</h2>

            {selectedAddress && (
              <div className="rounded-xl bg-canvas border border-stone-subtle p-3 text-xs space-y-1">
                <div className="text-ink-muted">配送至</div>
                <div className="font-medium text-ink">
                  {selectedAddress.contact} ·{' '}
                  <span className="tabular">{selectedAddress.phone}</span>
                </div>
                <div className="text-ink-secondary">
                  {selectedAddress.region} {selectedAddress.detail}
                </div>
              </div>
            )}

            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-ink-secondary">
                <span>商品小计</span>
                <span className="tabular">{formatMoney(cartSubtotal)}</span>
              </div>
              <div className="flex justify-between text-ink-secondary">
                <span>固定配送费</span>
                <span className="tabular">{formatMoney(cartFee)}</span>
              </div>
              <div className="pt-3 border-t border-stone-subtle flex items-baseline justify-between">
                <span className="font-medium text-ink">应付合计</span>
                <span className="text-2xl font-bold text-brand-deep tabular">
                  {formatMoney(total)}
                </span>
              </div>
            </div>

            {blockedReason && (
              <div className="rounded-xl bg-amberwarm-soft border border-amberwarm-border px-3 py-2 text-xs text-amberwarm">
                {blockedReason}
              </div>
            )}

            <button
              type="button"
              disabled={Boolean(blockedReason) || submitting || syncing}
              onClick={() => void handlePlaceOrder()}
              className="btn-primary btn-lg w-full"
            >
              <span>
                {submitting ? '正在提交订单…' : syncing ? '正在同步购物袋…' : '提交订单并模拟付款'}
              </span>
              {!submitting && !syncing && <ArrowRight className="w-4 h-4" />}
            </button>
            <p className="text-[11px] text-ink-muted text-center">
              下单时将校验最新报价并同事务扣减库存与记录模拟付款
            </p>
          </div>
        </aside>
      </div>

      <AddressModal
        editingAddr={editingAddr}
        onClose={() => setEditingAddr(null)}
        onSaved={async () => {
          await reload();
        }}
      />

      <RequoteModal
        requote={requote}
        submitting={submitting}
        onClose={() => setRequote(null)}
        onConfirm={(nextCmd) => {
          setRequote(null);
          void submitCommand(nextCmd);
        }}
      />
    </div>
  );
}
