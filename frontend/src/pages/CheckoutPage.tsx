import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  MapPin,
  Minus,
  Pencil,
  Plus,
  RefreshCw,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useRef, useState, type FormEvent} from 'react';
import {EmptyState, PageSkeleton} from '../components/EmptyState';
import {useAuth} from '../context/AuthContext';
import {Modal, useDialog} from '../context/DialogContext';
import {useToast} from '../context/ToastContext';
import {api, ApiError} from '../lib/api';
import {asBool, formatMoney, shopCoversRegion} from '../lib/format';
import {
  clearPendingCheckout,
  readPendingCheckout,
  safeUuid,
  savePendingCheckout,
} from '../lib/idempotency';
import type {
  Address,
  CartItem,
  CheckoutCommand,
  CheckoutResult,
  RequotePayload,
  SimilarOrder,
} from '../types/api';

interface SyncTask {
  targetQty: number;
  running: boolean;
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

  const [cart, setCart] = useState<CartItem[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [similar, setSimilar] = useState<SimilarOrder[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [pendingCmd, setPendingCmd] = useState<CheckoutCommand | null>(() =>
    actor ? readPendingCheckout(actor.id) : null,
  );
  const [initialLoading, setInitialLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const syncQueueRef = useRef<Map<number, SyncTask>>(new Map());

  // Address editor modal state
  const [editingAddr, setEditingAddr] = useState<Partial<Address> | null>(null);
  const [addrForm, setAddrForm] = useState({contact: '', phone: '', region: '', detail: ''});
  const [savingAddr, setSavingAddr] = useState(false);

  // Requote confirmation modal state
  const [requote, setRequote] = useState<{cmd: CheckoutCommand; quote: RequotePayload} | null>(
    null,
  );

  const loadData = useCallback(async () => {
    const [cartRows, addrRows, similarRows] = await Promise.all([
      api<CartItem[]>('/cart'),
      api<Address[]>('/addresses'),
      api<SimilarOrder[]>('/cart/similar'),
    ]);
    setCart(cartRows);
    setAddresses(addrRows);
    setSimilar(similarRows);
    setSelectedAddressId((prev) => {
      if (prev && addrRows.some((a) => a.id === prev)) return prev;
      const areas = cartRows[0]?.areas;
      const covered = areas ? addrRows.find((a) => shopCoversRegion(areas, a.region)) : undefined;
      return covered?.id ?? addrRows[0]?.id ?? null;
    });
    if (actor) {
      setPendingCmd(readPendingCheckout(actor.id));
    }
  }, [actor]);

  useEffect(() => {
    let active = true;
    onBusyChange?.(true);
    loadData()
      .catch((e) => {
        if (active) notify(e instanceof Error ? e.message : '加载结算信息失败', 'error');
      })
      .finally(() => {
        if (active) {
          setInitialLoading(false);
          onBusyChange?.(false);
        }
      });
    return () => {
      active = false;
    };
  }, [loadData, refreshSignal, notify, onBusyChange]);

  const subtotal = useMemo(
    () => cart.reduce((sum, i) => sum + i.quantity * i.price, 0),
    [cart],
  );
  const fee = cart[0]?.fee ?? 0;
  const total = subtotal + fee;
  const currentAreas = cart[0]?.areas ?? '';
  const selectedAddress = useMemo(
    () => addresses.find((a) => a.id === selectedAddressId) ?? null,
    [addresses, selectedAddressId],
  );
  const addressCovered = Boolean(
    selectedAddress && cart.length > 0 && shopCoversRegion(currentAreas, selectedAddress.region),
  );
  const hasInvalidItem = cart.some(
    (i) => !asBool(i.shelf) || i.stock < i.quantity || i.shop_status !== 'OPEN',
  );

  const blockedReason = useMemo(() => {
    if (pendingCmd) return '存在待查询的下单请求，请先查询或重试原请求';
    if (cart.length === 0) return '购物袋为空';
    if (hasInvalidItem) return '购物袋中有不可售、库存不足或店铺未营业的菜品';
    if (!selectedAddress) return '请先新增并选择收货地址';
    if (!addressCovered) return '所选地址超出店铺服务区，请更换地址';
    return null;
  }, [pendingCmd, cart.length, hasInvalidItem, selectedAddress, addressCovered]);

  const flushCartSync = useCallback(
    async (dishId: number) => {
      const queue = syncQueueRef.current;
      const task = queue.get(dishId);
      if (!task || task.running) return;
      task.running = true;

      try {
        while (true) {
          const qtyToSend = task.targetQty;
          try {
            await api('/cart/' + dishId, 'POST', {quantity: qtyToSend, replace: false});
          } catch (err) {
            notify(err instanceof Error ? err.message : '更新购物车失败', 'error');
            const authoritative = await api<CartItem[]>('/cart');
            setCart(authoritative);
            break;
          }
          if (task.targetQty === qtyToSend) break;
        }
        // Refresh similar-order detection silently after sync completes
        api<SimilarOrder[]>('/cart/similar')
          .then(setSimilar)
          .catch(() => {});
      } finally {
        queue.delete(dishId);
      }
    },
    [notify],
  );

  const updateCartItem = (dishId: number, qty: number) => {
    const clamped = Math.max(0, Math.min(99, qty));
    setCart((prev) =>
      clamped === 0
        ? prev.filter((i) => i.id !== dishId)
        : prev.map((i) => (i.id === dishId ? {...i, quantity: clamped} : i)),
    );
    const queue = syncQueueRef.current;
    const existing = queue.get(dishId);
    if (existing) {
      existing.targetQty = clamped;
    } else {
      queue.set(dishId, {targetQty: clamped, running: false});
    }
    void flushCartSync(dishId);
  };

  const openAddrModal = (addr?: Address) => {
    setEditingAddr(addr ?? {});
    setAddrForm({
      contact: addr?.contact ?? '',
      phone: addr?.phone ?? '',
      region: addr?.region ?? '',
      detail: addr?.detail ?? '',
    });
  };

  const saveAddress = async (e: FormEvent) => {
    e.preventDefault();
    setSavingAddr(true);
    try {
      const path = editingAddr?.id ? '/addresses/' + editingAddr.id : '/addresses';
      await api(path, 'POST', {
        contact: addrForm.contact.trim(),
        phone: addrForm.phone.trim(),
        region: addrForm.region.trim(),
        detail: addrForm.detail.trim(),
      });
      setEditingAddr(null);
      notify(editingAddr?.id ? '收货地址已更新' : '收货地址已新增', 'success');
      await loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : '保存地址失败', 'error');
    } finally {
      setSavingAddr(false);
    }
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
      await loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : '删除地址失败', 'error');
    }
  };

  const finishOrder = (order: CheckoutResult) => {
    if (!actor || !order.id) return;
    clearPendingCheckout(actor.id);
    setPendingCmd(null);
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
        await loadData();
      }
    } catch (err) {
      if (err instanceof ApiError && err.data?.code === 'REQUOTE') {
        clearPendingCheckout(actor.id);
        setPendingCmd(null);
        setRequote({cmd, quote: err.data as unknown as RequotePayload});
        await loadData();
        return;
      }
      if (err instanceof ApiError && err.status && err.status < 500) {
        clearPendingCheckout(actor.id);
        setPendingCmd(null);
        notify(err.message, 'error');
        await loadData();
        return;
      }
      notify('网络或服务异常，结果待查询，请使用原请求号查询或重试', 'warning');
      await loadData();
    } finally {
      setSubmitting(false);
    }
  };

  const handlePlaceOrder = () => {
    if (!selectedAddress || blockedReason) return;
    const cmd: CheckoutCommand = {
      addressId: selectedAddress.id,
      items: cart.map((i) => ({dishId: i.id, quantity: i.quantity, price: i.price})),
      confirmedTotal: total,
      confirmedFee: fee,
      requestNo: safeUuid(),
    };
    void submitCommand(cmd);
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
            onClick={() => handleRecover(pendingCmd)}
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
                    !asBool(item.shelf) ||
                    item.stock < item.quantity ||
                    item.shop_status !== 'OPEN';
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
                            onClick={() => updateCartItem(item.id, item.quantity - 1)}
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
                            onClick={() => updateCartItem(item.id, item.quantity + 1)}
                            className="w-7 h-7 rounded-lg bg-white hover:bg-parchment active:scale-95 flex items-center justify-center text-ink-secondary transition-transform disabled:opacity-35"
                            aria-label="增加份数"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => updateCartItem(item.id, 0)}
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

          {/* Address Cards */}
          <section className="editorial-card p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-semibold text-ink">收货地址</h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  {cart.length > 0 ? `当前店铺服务区：${currentAreas}` : '管理您的常用收货地址'}
                </p>
              </div>
              <button type="button" onClick={() => openAddrModal()} className="btn-soft btn-sm">
                <Plus className="w-3.5 h-3.5" />
                <span>新增地址</span>
              </button>
            </div>

            {addresses.length === 0 ? (
              <div className="rounded-xl border border-dashed border-stone-hover p-6 text-center text-sm text-ink-muted">
                暂无收货地址，请先新增一条配送地址。
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {addresses.map((addr) => {
                  const selected = addr.id === selectedAddressId;
                  const covered = cart.length === 0 || shopCoversRegion(currentAreas, addr.region);
                  return (
                    <div
                      key={addr.id}
                      onClick={() => setSelectedAddressId(addr.id)}
                      role="radio"
                      aria-checked={selected}
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedAddressId(addr.id);
                        }
                      }}
                      className={`cursor-pointer rounded-2xl border p-4 transition-all flex flex-col justify-between gap-3 ${
                        selected
                          ? 'bg-brand-soft/35 border-brand ring-1 ring-brand/20'
                          : 'bg-ivory border-stone-line hover:border-stone-hover'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-1.5 font-medium text-sm text-ink">
                            {selected && <CheckCircle2 className="w-4 h-4 text-brand shrink-0" />}
                            <span>{addr.contact}</span>
                            <span className="text-ink-muted font-normal tabular">{addr.phone}</span>
                          </div>
                          {cart.length > 0 && (
                            <span
                              className={`text-[11px] font-medium px-2 py-0.5 rounded-full border shrink-0 ${
                                covered
                                  ? 'bg-sage-soft text-sage border-sage-border'
                                  : 'bg-crimson-soft text-crimson border-crimson-border'
                              }`}
                            >
                              {covered ? '可配送' : '超服务区'}
                            </span>
                          )}
                        </div>
                        <p className="mt-2 text-xs text-ink-secondary flex items-start gap-1.5 leading-relaxed">
                          <MapPin className="w-3.5 h-3.5 text-ink-muted shrink-0 mt-0.5" />
                          <span>
                            <strong className="font-medium text-ink">{addr.region}</strong>{' '}
                            {addr.detail}
                          </span>
                        </p>
                      </div>

                      <div
                        className="flex items-center justify-end gap-1 pt-2 border-t border-stone-subtle"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => openAddrModal(addr)}
                          className="btn-ghost btn-sm px-2.5"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>编辑</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteAddress(addr)}
                          className="btn-ghost btn-sm px-2.5 text-crimson hover:bg-crimson-soft hover:text-crimson"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>删除</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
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
                <span className="tabular">{formatMoney(subtotal)}</span>
              </div>
              <div className="flex justify-between text-ink-secondary">
                <span>固定配送费</span>
                <span className="tabular">{formatMoney(fee)}</span>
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
              disabled={Boolean(blockedReason) || submitting}
              onClick={handlePlaceOrder}
              className="btn-primary btn-lg w-full"
            >
              <span>{submitting ? '正在提交订单…' : '提交订单并模拟付款'}</span>
              {!submitting && <ArrowRight className="w-4 h-4" />}
            </button>
            <p className="text-[11px] text-ink-muted text-center">
              下单时将校验最新报价并同事务扣减库存与记录模拟付款
            </p>
          </div>
        </aside>
      </div>

      {/* Address Create/Edit Modal */}
      <Modal
        open={editingAddr !== null}
        title={editingAddr?.id ? '编辑收货地址' : '新增收货地址'}
        onClose={() => setEditingAddr(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={saveAddress} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">联系人</label>
              <input
                type="text"
                required
                maxLength={80}
                className="editorial-input"
                placeholder="如：王同学"
                value={addrForm.contact}
                onChange={(e) => setAddrForm((f) => ({...f, contact: e.target.value}))}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">手机号</label>
              <input
                type="tel"
                required
                className="editorial-input tabular"
                placeholder="13800000001"
                value={addrForm.phone}
                onChange={(e) => setAddrForm((f) => ({...f, phone: e.target.value}))}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1.5">
              服务区域
            </label>
            <input
              type="text"
              required
              maxLength={100}
              className="editorial-input"
              placeholder="如：仙林校区（需与店铺服务区匹配）"
              value={addrForm.region}
              onChange={(e) => setAddrForm((f) => ({...f, region: e.target.value}))}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1.5">详细地址</label>
            <input
              type="text"
              required
              maxLength={240}
              className="editorial-input"
              placeholder="楼栋、门牌号等"
              value={addrForm.detail}
              onChange={(e) => setAddrForm((f) => ({...f, detail: e.target.value}))}
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setEditingAddr(null)}>
              取消
            </button>
            <button type="submit" disabled={savingAddr} className="btn-primary">
              {savingAddr ? '保存中…' : '保存地址'}
            </button>
          </div>
        </form>
      </Modal>

      {/* REQUOTE Diff Confirmation Modal */}
      <Modal
        open={requote !== null}
        title="报价已变更，请确认新金额"
        subtitle="菜品单价或配送费在您结算期间发生变化，确认后将使用新请求号重新下单。"
        onClose={() => setRequote(null)}
        maxWidth="max-w-md"
      >
        {requote && (
          <div className="space-y-4">
            <div className="rounded-xl bg-amberwarm-soft border border-amberwarm-border p-3.5 flex items-center justify-between text-sm">
              <span className="text-ink-secondary">总计变化</span>
              <div className="flex items-center gap-2 tabular font-semibold">
                <span className="text-ink-muted line-through">
                  {formatMoney(requote.quote.oldTotal)}
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-amberwarm" />
                <span className="text-brand-deep text-base">
                  {formatMoney(requote.quote.total)}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-stone-line divide-y divide-stone-subtle text-sm">
              {requote.quote.items.map((item) => (
                <div key={item.id} className="px-3.5 py-2.5 flex justify-between gap-2">
                  <span className="text-ink">
                    {item.name} <span className="text-ink-muted">× {item.quantity}</span>
                  </span>
                  <span className="tabular font-medium text-ink">
                    {formatMoney(item.price)} / 份
                  </span>
                </div>
              ))}
              <div className="px-3.5 py-2.5 flex justify-between text-xs text-ink-secondary bg-canvas">
                <span>最新配送费</span>
                <span className="tabular font-medium text-ink">
                  {formatMoney(requote.quote.fee)}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button type="button" className="btn-secondary" onClick={() => setRequote(null)}>
                取消
              </button>
              <button
                type="button"
                disabled={submitting}
                className="btn-primary"
                onClick={() => {
                  const nextCmd: CheckoutCommand = {
                    ...requote.cmd,
                    requestNo: safeUuid(),
                    confirmedTotal: requote.quote.total,
                    confirmedFee: requote.quote.fee,
                    items: requote.quote.items.map((i) => ({
                      dishId: i.id,
                      quantity: i.quantity,
                      price: i.price,
                    })),
                  };
                  setRequote(null);
                  void submitCommand(nextCmd);
                }}
              >
                确认新报价并下单
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
