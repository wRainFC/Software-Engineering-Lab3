import {
  ArrowRight,
  MapPin,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Store,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useState, type FormEvent} from 'react';
import {EmptyState, PageSkeleton} from '../components/EmptyState';
import {StatusBadge} from '../components/StatusBadge';
import {useDialog} from '../context/DialogContext';
import {useToast} from '../context/ToastContext';
import {api, ApiError, qs} from '../lib/api';
import {asBool, formatMoney, parseYuanToCents, splitAreas} from '../lib/format';
import type {CartItem, Dish, Shop} from '../types/api';

interface BrowseFilter {
  keyword: string;
  category: string;
  minYuan: string;
  maxYuan: string;
  sellable: string;
  status: string;
}

const EMPTY_FILTER: BrowseFilter = {
  keyword: '',
  category: '',
  minYuan: '',
  maxYuan: '',
  sellable: '',
  status: '',
};

export function BrowsePage({
  refreshSignal,
  onGo,
  onBusyChange,
}: {
  refreshSignal: number;
  onGo: (route: string) => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const {notify} = useToast();
  const {confirm} = useDialog();

  const [shops, setShops] = useState<Shop[]>([]);
  const [selectedShopId, setSelectedShopId] = useState<number | null>(null);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [allCategories, setAllCategories] = useState<string[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [draft, setDraft] = useState<BrowseFilter>(EMPTY_FILTER);
  const [applied, setApplied] = useState<BrowseFilter>(EMPTY_FILTER);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [busyDishId, setBusyDishId] = useState<number | null>(null);

  const loadShopsAndCart = useCallback(async () => {
    const [shopRows, cartRows] = await Promise.all([
      api<Shop[]>('/shops'),
      api<CartItem[]>('/cart'),
    ]);
    setShops(shopRows);
    setCart(cartRows);
    setSelectedShopId((prev) =>
      prev && shopRows.some((s) => s.id === prev) ? prev : (shopRows[0]?.id ?? null),
    );
    return shopRows;
  }, []);

  const loadDishes = useCallback(async (shopId: number, f: BrowseFilter) => {
    const min = f.minYuan.trim() ? parseYuanToCents(f.minYuan) : undefined;
    const max = f.maxYuan.trim() ? parseYuanToCents(f.maxYuan) : undefined;
    const query = qs({
      shop: shopId,
      keyword: f.keyword.trim(),
      category: f.category.trim(),
      min,
      max,
      sellable: f.sellable,
      status: f.status,
    });
    const rows = await api<Dish[]>('/dishes?' + query);
    setDishes(rows);
    if (!f.category && !f.keyword && !f.minYuan && !f.maxYuan && !f.sellable && !f.status) {
      setAllCategories(Array.from(new Set(rows.map((d) => d.category).filter(Boolean))));
    }
  }, []);

  // Load shops and cart on mount & manual refresh
  useEffect(() => {
    let active = true;
    onBusyChange?.(true);
    loadShopsAndCart()
      .catch((e) => {
        if (active) notify(e instanceof Error ? e.message : '加载店铺失败', 'error');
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
  }, [loadShopsAndCart, refreshSignal, notify, onBusyChange]);

  // Load dishes whenever selectedShopId, applied filter, or refreshSignal changes
  useEffect(() => {
    if (!selectedShopId) return;
    let active = true;
    onBusyChange?.(true);
    loadDishes(selectedShopId, applied)
      .catch((e) => {
        if (active) notify(e instanceof Error ? e.message : '加载菜品失败', 'error');
      })
      .finally(() => {
        if (active) onBusyChange?.(false);
      });
    return () => {
      active = false;
    };
  }, [selectedShopId, applied, refreshSignal, loadDishes, notify, onBusyChange]);

  const currentShop = useMemo(
    () => shops.find((s) => s.id === selectedShopId) ?? shops[0] ?? null,
    [shops, selectedShopId],
  );

  const cartMap = useMemo(() => {
    const m = new Map<number, CartItem>();
    for (const item of cart) m.set(item.id, item);
    return m;
  }, [cart]);

  const cartCount = useMemo(() => cart.reduce((sum, i) => sum + i.quantity, 0), [cart]);
  const cartSubtotal = useMemo(
    () => cart.reduce((sum, i) => sum + i.quantity * i.price, 0),
    [cart],
  );
  const cartFee = cart[0]?.fee ?? 0;

  const updateCartQty = async (dishId: number, nextQty: number) => {
    if (busyDishId !== null) return;
    const clamped = Math.max(0, Math.min(99, nextQty));
    setBusyDishId(dishId);
    try {
      await api('/cart/' + dishId, 'POST', {quantity: clamped, replace: false});
      const latestCart = await api<CartItem[]>('/cart');
      setCart(latestCart);
    } catch (err) {
      if (err instanceof ApiError && err.data?.code === 'SWITCH_SHOP') {
        const ok = await confirm({
          title: '切换店铺将清空当前购物袋',
          description: `您当前购物袋中已有「${cart[0]?.shop_name ?? '其他店铺'}」的菜品。单笔订单仅支持同一家店铺，是否清空并加入该菜品？`,
          confirmLabel: '清空并加入',
          danger: true,
        });
        if (ok) {
          try {
            await api('/cart/' + dishId, 'POST', {quantity: clamped, replace: true});
            const latestCart = await api<CartItem[]>('/cart');
            setCart(latestCart);
            notify('已切换店铺并更新购物袋', 'success');
          } catch (e2) {
            notify(e2 instanceof Error ? e2.message : '加入购物袋失败', 'error');
          }
        }
      } else {
        notify(err instanceof Error ? err.message : '更新购物袋失败', 'error');
      }
    } finally {
      setBusyDishId(null);
    }
  };

  const applyFilter = (e?: FormEvent) => {
    e?.preventDefault();
    if (draft.minYuan.trim() && parseYuanToCents(draft.minYuan) === null) {
      notify('最低价格式有误，请输入最多两位小数的正数（元）', 'warning');
      return;
    }
    if (draft.maxYuan.trim() && parseYuanToCents(draft.maxYuan) === null) {
      notify('最高价格式有误，请输入最多两位小数的正数（元）', 'warning');
      return;
    }
    const minCents = draft.minYuan.trim() ? parseYuanToCents(draft.minYuan) : null;
    const maxCents = draft.maxYuan.trim() ? parseYuanToCents(draft.maxYuan) : null;
    if (minCents !== null && maxCents !== null && minCents > maxCents) {
      notify('最低价不能高于最高价', 'warning');
      return;
    }
    setApplied({...draft});
  };

  const resetFilters = () => {
    setDraft(EMPTY_FILTER);
    setApplied(EMPTY_FILTER);
  };

  const selectShop = (id: number) => {
    setSelectedShopId(id);
    setAllCategories([]);
    setDraft(EMPTY_FILTER);
    setApplied(EMPTY_FILTER);
  };

  if (initialLoading) return <PageSkeleton cards={4} />;

  if (!currentShop) {
    return (
      <EmptyState
        icon={<Store className="w-5 h-5" />}
        title="暂无营业店铺"
        description="待商家创建店铺并上架菜品后，即可在此浏览下单。"
      />
    );
  }

  const hasActiveFilter = Object.values(applied).some(Boolean);

  return (
    <div className="space-y-6 pb-20 xl:pb-4">
      {/* Shop Switcher Strip */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            精选门店 ({shops.length})
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {shops.map((shop) => {
            const active = shop.id === currentShop.id;
            const areas = splitAreas(shop.areas);
            return (
              <button
                key={shop.id}
                type="button"
                onClick={() => selectShop(shop.id)}
                className={`text-left rounded-2xl p-4 border transition-all ${
                  active
                    ? 'bg-white border-brand shadow-card ring-1 ring-brand/20'
                    : 'bg-ivory/80 border-stone-line hover:bg-white hover:border-stone-hover'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-ink truncate">{shop.name}</span>
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-xs text-ink-secondary tabular">
                      <span>配送费 {formatMoney(shop.fee)}</span>
                      <span className="text-stone-hover">·</span>
                      <span className="truncate">{shop.phone}</span>
                    </div>
                  </div>
                  <StatusBadge code={shop.status} />
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {areas.map((area) => (
                    <span
                      key={area}
                      className="inline-flex items-center gap-1 rounded-md bg-parchment px-2 py-0.5 text-[11px] text-ink-secondary"
                    >
                      <MapPin className="w-2.5 h-2.5 text-ink-muted" />
                      {area}
                    </span>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Content + Sticky Cart Sidebar */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_330px] gap-6 items-start">
        <div className="space-y-4 min-w-0">
          {/* Shop Banner & Filter Controls */}
          <div className="editorial-card p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="font-serif text-xl font-bold text-ink">{currentShop.name}</h2>
                  <StatusBadge code={currentShop.status} />
                </div>
                <p className="text-xs text-ink-secondary mt-1">
                  服务区域：{splitAreas(currentShop.areas).join('、') || '—'} · 固定配送费{' '}
                  <span className="tabular font-medium text-ink">{formatMoney(currentShop.fee)}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className={`btn-secondary btn-sm ${showAdvanced ? 'border-brand text-brand-deep bg-brand-soft/40' : ''}`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>高级筛选</span>
              </button>
            </div>

            {/* Search + Category Quick Pills */}
            <form onSubmit={applyFilter} className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    className="editorial-input pl-9"
                    placeholder="搜索菜品名称…"
                    value={draft.keyword}
                    onChange={(e) => setDraft((d) => ({...d, keyword: e.target.value}))}
                  />
                </div>
                <button type="submit" className="btn-primary">
                  搜索
                </button>
                {hasActiveFilter && (
                  <button type="button" onClick={resetFilters} className="btn-ghost">
                    重置
                  </button>
                )}
              </div>

              {allCategories.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const next = {...draft, category: ''};
                      setDraft(next);
                      setApplied(next);
                    }}
                    className={`rounded-full px-3 py-1 text-xs font-medium border transition-colors ${
                      applied.category === ''
                        ? 'bg-ink text-white border-ink'
                        : 'bg-canvas text-ink-secondary border-stone-line hover:border-stone-hover'
                    }`}
                  >
                    全部菜品
                  </button>
                  {allCategories.map((cat) => {
                    const on = applied.category === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          const next = {...draft, category: on ? '' : cat};
                          setDraft(next);
                          setApplied(next);
                        }}
                        className={`rounded-full px-3 py-1 text-xs font-medium border transition-colors ${
                          on
                            ? 'bg-brand text-white border-brand'
                            : 'bg-canvas text-ink-secondary border-stone-line hover:border-stone-hover'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              )}

              {showAdvanced && (
                <div className="pt-3 border-t border-stone-subtle grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-ink-muted mb-1">分类名称</label>
                    <input
                      type="text"
                      className="editorial-input h-9 text-xs"
                      placeholder="如：面食"
                      value={draft.category}
                      onChange={(e) => setDraft((d) => ({...d, category: e.target.value}))}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-ink-muted mb-1">最低价（元）</label>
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
                    <label className="block text-[11px] font-medium text-ink-muted mb-1">最高价（元）</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      className="editorial-input h-9 text-xs tabular"
                      placeholder="99.00"
                      value={draft.maxYuan}
                      onChange={(e) => setDraft((d) => ({...d, maxYuan: e.target.value}))}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-ink-muted mb-1">营业状态</label>
                    <select
                      className="editorial-input h-9 text-xs"
                      value={draft.status}
                      onChange={(e) => setDraft((d) => ({...d, status: e.target.value}))}
                    >
                      <option value="">全部</option>
                      <option value="OPEN">营业中</option>
                      <option value="PAUSED">已停业</option>
                      <option value="CLOSED">平台关闭</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-ink-muted mb-1">可售状态</label>
                    <select
                      className="editorial-input h-9 text-xs"
                      value={draft.sellable}
                      onChange={(e) => setDraft((d) => ({...d, sellable: e.target.value}))}
                    >
                      <option value="">全部</option>
                      <option value="true">仅可售</option>
                      <option value="false">不可售</option>
                    </select>
                  </div>
                </div>
              )}
            </form>
          </div>

          {/* Dish Grid */}
          {dishes.length === 0 ? (
            <EmptyState
              icon={<UtensilsCrossed className="w-5 h-5" />}
              title="没有匹配的菜品"
              description="可以尝试调整筛选条件或切换其他店铺。"
              action={
                hasActiveFilter ? (
                  <button type="button" onClick={resetFilters} className="btn-secondary btn-sm">
                    清空筛选条件
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {dishes.map((d) => {
                const sellable = asBool(d.sellable);
                const inCart = cartMap.get(d.id);
                const qty = inCart?.quantity ?? 0;
                const busy = busyDishId === d.id;
                const lowStock = d.stock > 0 && d.stock <= 5;

                return (
                  <article
                    key={d.id}
                    className={`editorial-card p-4 flex flex-col justify-between gap-4 transition-all ${
                      sellable ? 'hover:border-stone-hover hover:shadow-lift' : 'opacity-75 bg-ivory'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <span className="inline-block rounded-md bg-parchment px-2 py-0.5 text-[11px] font-medium text-ink-secondary">
                          {d.category}
                        </span>
                        <h3 className="mt-2 text-base font-semibold text-ink leading-snug">
                          {d.name}
                        </h3>
                        <p className="mt-1 text-xs text-ink-muted tabular">
                          {d.stock === 0 ? (
                            <span className="text-crimson font-medium">已售罄</span>
                          ) : !asBool(d.shelf) ? (
                            <span className="text-ink-muted">暂已下架</span>
                          ) : lowStock ? (
                            <span className="text-amberwarm font-medium">仅剩 {d.stock} 份</span>
                          ) : (
                            <span>库存 {d.stock} 份</span>
                          )}
                        </p>
                      </div>
                      <div className="w-11 h-11 rounded-2xl bg-brand-soft/70 border border-brand-border/50 text-brand flex items-center justify-center shrink-0">
                        <UtensilsCrossed className="w-4 h-4" />
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-stone-subtle">
                      <div className="text-lg font-bold text-ink tabular">
                        {formatMoney(d.price)}
                      </div>

                      {!sellable ? (
                        <span className="text-xs font-medium text-ink-muted px-2.5 py-1 rounded-lg bg-parchment">
                          暂不可售
                        </span>
                      ) : qty > 0 ? (
                        <div className="inline-flex items-center gap-1 rounded-xl border border-brand-border bg-brand-soft/50 p-0.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => updateCartQty(d.id, qty - 1)}
                            className="w-7 h-7 rounded-lg bg-white text-brand-deep hover:bg-brand-soft flex items-center justify-center transition-colors disabled:opacity-40"
                            aria-label="减少一份"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-7 text-center text-sm font-semibold text-brand-deep tabular">
                            {qty}
                          </span>
                          <button
                            type="button"
                            disabled={busy || qty >= Math.min(99, d.stock)}
                            onClick={() => updateCartQty(d.id, qty + 1)}
                            className="w-7 h-7 rounded-lg bg-brand text-white hover:bg-brand-hover flex items-center justify-center transition-colors disabled:opacity-40"
                            aria-label="增加一份"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => updateCartQty(d.id, 1)}
                          className="btn-soft btn-sm"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>加入购物袋</span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Desktop Sticky Cart Panel */}
        <aside className="hidden xl:block sticky top-24">
          <div className="editorial-card overflow-hidden">
            <div className="px-5 py-4 bg-parchment/70 border-b border-stone-line flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-brand" />
                <h3 className="text-sm font-semibold text-ink">单店购物袋</h3>
              </div>
              {cartCount > 0 && (
                <span className="rounded-full bg-brand text-white text-xs font-semibold px-2 py-0.5 tabular">
                  {cartCount} 件
                </span>
              )}
            </div>

            {cart.length === 0 ? (
              <div className="p-6 text-center">
                <p className="text-sm text-ink-secondary">购物袋还是空的</p>
                <p className="text-xs text-ink-muted mt-1">点击菜品卡片加入购物袋</p>
              </div>
            ) : (
              <div className="p-5 space-y-4">
                <div className="text-xs text-ink-muted flex items-center justify-between">
                  <span>店铺</span>
                  <span className="font-medium text-ink">{cart[0].shop_name}</span>
                </div>

                <ul className="divide-y divide-stone-subtle max-h-[300px] overflow-y-auto -mx-1 px-1">
                  {cart.map((item) => {
                    const busy = busyDishId === item.id;
                    return (
                      <li key={item.id} className="py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-ink truncate">{item.name}</div>
                          <div className="text-xs text-ink-muted tabular">
                            {formatMoney(item.price)} × {item.quantity}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => updateCartQty(item.id, item.quantity - 1)}
                            className="w-6 h-6 rounded-md border border-stone-line hover:bg-parchment flex items-center justify-center text-ink-secondary"
                            aria-label="减少"
                          >
                            {item.quantity === 1 ? (
                              <Trash2 className="w-3 h-3 text-crimson" />
                            ) : (
                              <Minus className="w-3 h-3" />
                            )}
                          </button>
                          <span className="w-5 text-center text-xs font-semibold tabular">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={busy || item.quantity >= Math.min(99, item.stock)}
                            onClick={() => updateCartQty(item.id, item.quantity + 1)}
                            className="w-6 h-6 rounded-md border border-stone-line hover:bg-parchment flex items-center justify-center text-ink-secondary"
                            aria-label="增加"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                <div className="pt-3 border-t border-stone-subtle space-y-1.5 text-xs">
                  <div className="flex justify-between text-ink-secondary">
                    <span>商品小计</span>
                    <span className="tabular">{formatMoney(cartSubtotal)}</span>
                  </div>
                  <div className="flex justify-between text-ink-secondary">
                    <span>预计配送费</span>
                    <span className="tabular">{formatMoney(cartFee)}</span>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-ink pt-1.5">
                    <span>预计合计</span>
                    <span className="tabular text-brand-deep">
                      {formatMoney(cartSubtotal + cartFee)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onGo('checkout')}
                  className="btn-primary btn-lg w-full"
                >
                  <span>去结算</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Mobile Floating Checkout Bar */}
      <div className="xl:hidden fixed bottom-4 inset-x-4 z-30">
        <div className="max-w-lg mx-auto rounded-2xl bg-ink text-white px-4 py-3 shadow-modal flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative w-9 h-9 rounded-xl bg-brand flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4" />
              {cartCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] rounded-full bg-white text-brand-deep text-[10px] font-bold flex items-center justify-center px-1 tabular">
                  {cartCount}
                </span>
              )}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold tabular">
                {cart.length ? formatMoney(cartSubtotal + cartFee) : '购物袋为空'}
              </div>
              <div className="text-[11px] text-white/70 truncate">
                {cart.length ? `${cart[0].shop_name} · 含配送费 ${formatMoney(cartFee)}` : '挑选心仪菜品'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onGo('checkout')}
            className="btn-primary btn-sm shrink-0"
          >
            <span>去结算</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
