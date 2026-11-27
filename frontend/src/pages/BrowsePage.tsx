import {
  ArrowRight,
  Check,
  Coffee,
  Flame,
  MapPin,
  Minus,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Soup,
  Store,
  Trash2,
  Utensils,
  UtensilsCrossed,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useRef, useState, type FormEvent} from 'react';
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

function getCategoryVisual(category: string) {
  if (/面|粉|汤|粥/.test(category)) {
    return {
      icon: Soup,
      bg: 'bg-[#FFF0E6] text-[#B8411E] border-[#F6CDB8]',
      accent: 'text-[#B8411E]',
    };
  }
  if (/饮|茶|豆浆|咖啡|奶|汁/.test(category)) {
    return {
      icon: Coffee,
      bg: 'bg-[#EEF6F0] text-[#1E6F43] border-[#C5E3CE]',
      accent: 'text-[#1E6F43]',
    };
  }
  if (/饭|盖|炒|烧|套餐/.test(category)) {
    return {
      icon: Flame,
      bg: 'bg-[#FEF5E2] text-[#A15C07] border-[#F2D59B]',
      accent: 'text-[#A15C07]',
    };
  }
  return {
    icon: Utensils,
    bg: 'bg-parchment text-ink-secondary border-stone-line',
    accent: 'text-ink-secondary',
  };
}

function splitPrice(cents: number): {whole: string; frac: string} {
  const fixed = (Number(cents) / 100).toFixed(2);
  const [whole, frac] = fixed.split('.');
  return {whole, frac};
}

interface SyncTask {
  targetQty: number;
  replace: boolean;
  running: boolean;
}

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

  const syncQueueRef = useRef<Map<number, SyncTask>>(new Map());
  const cartRef = useRef<CartItem[]>([]);
  cartRef.current = cart;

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

  const flushDishSync = useCallback(
    async (dishId: number) => {
      const queue = syncQueueRef.current;
      const task = queue.get(dishId);
      if (!task || task.running) return;
      task.running = true;

      try {
        while (true) {
          const qtyToSend = task.targetQty;
          const replaceToSend = task.replace;
          task.replace = false;

          try {
            await api('/cart/' + dishId, 'POST', {quantity: qtyToSend, replace: replaceToSend});
          } catch (err) {
            if (err instanceof ApiError && err.data?.code === 'SWITCH_SHOP') {
              const ok = await confirm({
                title: '切换店铺将清空当前购物袋',
                description: '单笔订单仅支持同一家店铺，是否清空原购物袋并加入该菜品？',
                confirmLabel: '清空并加入',
                danger: true,
              });
              if (ok) {
                await api('/cart/' + dishId, 'POST', {quantity: qtyToSend, replace: true});
                const authoritative = await api<CartItem[]>('/cart');
                setCart(authoritative);
                notify('已切换店铺并更新购物袋', 'success');
              } else {
                const authoritative = await api<CartItem[]>('/cart');
                setCart(authoritative);
              }
              break;
            }
            notify(err instanceof Error ? err.message : '更新购物袋失败', 'error');
            const authoritative = await api<CartItem[]>('/cart');
            setCart(authoritative);
            break;
          }

          if (task.targetQty === qtyToSend && !task.replace) {
            break;
          }
        }
      } finally {
        queue.delete(dishId);
      }
    },
    [confirm, notify],
  );

  const applyOptimisticCart = useCallback(
    (
      dish: {
        id: number;
        shop_id: number;
        name: string;
        price: number;
        stock: number;
        shelf: boolean | number;
        fee: number;
        shop_name: string;
        shop_status: Shop['status'];
        areas?: string;
      },
      nextQty: number,
      replace: boolean,
    ) => {
      const clamped = Math.max(0, Math.min(99, nextQty));
      setCart((prev) => {
        const base = replace ? [] : prev;
        if (clamped === 0) {
          return base.filter((i) => i.id !== dish.id);
        }
        const exists = base.find((i) => i.id === dish.id);
        if (exists) {
          return base.map((i) => (i.id === dish.id ? {...i, quantity: clamped} : i));
        }
        const shopAreas =
          dish.areas ?? shops.find((s) => s.id === dish.shop_id)?.areas ?? currentShop?.areas ?? '';
        return [
          ...base,
          {
            id: dish.id,
            shop_id: dish.shop_id,
            name: dish.name,
            price: dish.price,
            stock: dish.stock,
            shelf: dish.shelf,
            fee: dish.fee,
            shop_name: dish.shop_name,
            areas: shopAreas,
            shop_status: dish.shop_status,
            quantity: clamped,
          },
        ];
      });

      const queue = syncQueueRef.current;
      const existingTask = queue.get(dish.id);
      if (existingTask) {
        existingTask.targetQty = clamped;
        if (replace) existingTask.replace = true;
      } else {
        queue.set(dish.id, {targetQty: clamped, replace, running: false});
      }
      void flushDishSync(dish.id);
    },
    [shops, currentShop?.areas, flushDishSync],
  );

  const handleDishQtyChange = async (dish: Dish | CartItem, nextQty: number) => {
    const clamped = Math.max(0, Math.min(99, nextQty));
    const currentCart = cartRef.current;
    const isForeignShop =
      clamped > 0 && currentCart.length > 0 && currentCart[0].shop_id !== dish.shop_id;

    if (isForeignShop) {
      const ok = await confirm({
        title: '切换店铺将清空当前购物袋',
        description: `当前购物袋已有「${currentCart[0].shop_name}」的菜品。单笔订单仅支持同一家店铺，是否清空并加入「${dish.name}」？`,
        confirmLabel: '清空并加入',
        danger: true,
      });
      if (!ok) return;
      applyOptimisticCart(dish, clamped, true);
      notify('已切换店铺并更新购物袋', 'success');
      return;
    }

    applyOptimisticCart(dish, clamped, false);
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
    if (id === selectedShopId) return;
    setSelectedShopId(id);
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
      {/* Storefront Cards (店铺门头) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ink">合作门店</h2>
          <span className="text-xs text-ink-muted tabular">共 {shops.length} 家</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {shops.map((shop) => {
            const active = shop.id === currentShop.id;
            const shopAreas = splitAreas(shop.areas);
            return (
              <button
                key={shop.id}
                type="button"
                onClick={() => selectShop(shop.id)}
                className={`group text-left rounded-2xl overflow-hidden border transition-all ${
                  active
                    ? 'bg-white border-brand shadow-lift ring-1 ring-brand/20'
                    : 'bg-ivory border-stone-line hover:bg-white hover:border-stone-hover hover:shadow-card'
                }`}
              >
                {/* Storefront Awning Strip */}
                <div
                  className={`h-1.5 w-full transition-colors ${
                    active ? 'bg-brand' : 'bg-stone-line group-hover:bg-stone-hover'
                  }`}
                />
                <div className="p-4 sm:p-5 space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-11 h-11 rounded-2xl border flex items-center justify-center font-serif text-lg font-bold shrink-0 transition-colors ${
                          active
                            ? 'bg-brand text-white border-brand shadow-sm'
                            : 'bg-parchment text-ink border-stone-line group-hover:bg-brand-soft group-hover:text-brand-deep group-hover:border-brand-border'
                        }`}
                      >
                        {shop.name.slice(0, 1)}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-serif text-base font-bold text-ink truncate">
                          {shop.name}
                        </h3>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-ink-secondary tabular">
                          <span>配送费 {formatMoney(shop.fee)}</span>
                          <span className="text-stone-hover">·</span>
                          <span className="inline-flex items-center gap-1 truncate">
                            <Phone className="w-3 h-3 text-ink-muted shrink-0" />
                            {shop.phone}
                          </span>
                        </div>
                      </div>
                    </div>
                    <StatusBadge code={shop.status} />
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-stone-subtle">
                    <div className="flex flex-wrap gap-1.5 min-w-0">
                      {shopAreas.map((area) => (
                        <span
                          key={area}
                          className="inline-flex items-center gap-1 rounded-md bg-parchment/90 px-2 py-0.5 text-xs text-ink-secondary"
                        >
                          <MapPin className="w-3 h-3 text-brand shrink-0" />
                          {area}
                        </span>
                      ))}
                    </div>
                    <span
                      className={`shrink-0 inline-flex items-center gap-1 text-xs font-semibold ${
                        active ? 'text-brand' : 'text-ink-muted group-hover:text-ink'
                      }`}
                    >
                      {active ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>当前门店</span>
                        </>
                      ) : (
                        <span>进店选购</span>
                      )}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Menu + Sticky Shopping Bag */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-6 items-start">
        <div className="space-y-4 min-w-0">
          {/* Focused Menu Toolbar (no redundant shop metadata) */}
          <section className="editorial-card overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-stone-subtle">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <h2 className="font-serif text-lg font-bold text-ink">
                    {currentShop.name} · 菜单
                  </h2>
                  <span className="text-xs text-ink-muted tabular">{dishes.length} 道菜品</span>
                </div>

                <form
                  onSubmit={applyFilter}
                  className="flex items-center gap-2 w-full md:w-auto shrink-0"
                >
                  <div className="relative flex-1 md:w-56">
                    <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      className="editorial-input h-9 pl-9 text-sm"
                      placeholder="搜本店菜品…"
                      value={draft.keyword}
                      onChange={(e) => setDraft((d) => ({...d, keyword: e.target.value}))}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAdvanced((v) => !v)}
                    className={`btn-secondary h-9 px-3 ${
                      showAdvanced ? 'border-brand text-brand-deep bg-brand-soft/40' : ''
                    }`}
                    title="更多筛选"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline text-xs">筛选</span>
                  </button>
                  <button type="submit" className="btn-primary h-9 px-3.5 text-xs">
                    搜索
                  </button>
                </form>
              </div>

              {showAdvanced && (
                <form
                  onSubmit={applyFilter}
                  className="mt-4 pt-4 border-t border-stone-subtle grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3 items-end"
                >
                  <div>
                    <label className="block text-xs font-medium text-ink-muted mb-1">
                      分类名称
                    </label>
                    <input
                      type="text"
                      className="editorial-input h-9 text-xs"
                      placeholder="如：面食"
                      value={draft.category}
                      onChange={(e) => setDraft((d) => ({...d, category: e.target.value}))}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-ink-muted mb-1">
                      最低价（元）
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
                    <label className="block text-xs font-medium text-ink-muted mb-1">
                      最高价（元）
                    </label>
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
                    <label className="block text-xs font-medium text-ink-muted mb-1">
                      营业状态
                    </label>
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
                    <label className="block text-xs font-medium text-ink-muted mb-1">
                      可售状态
                    </label>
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
                </form>
              )}
            </div>

            {/* Category Pills Bar */}
            <div className="px-4 sm:px-5 py-3 bg-canvas/70 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const next = {...draft, category: ''};
                    setDraft(next);
                    setApplied(next);
                  }}
                  className={`rounded-full px-3.5 py-1 text-xs font-medium transition-colors ${
                    applied.category === ''
                      ? 'bg-brand text-white shadow-sm'
                      : 'bg-white text-ink-secondary border border-stone-line hover:border-stone-hover hover:text-ink'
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
                      className={`rounded-full px-3.5 py-1 text-xs font-medium transition-colors ${
                        on
                          ? 'bg-brand text-white shadow-sm'
                          : 'bg-white text-ink-secondary border border-stone-line hover:border-stone-hover hover:text-ink'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-xs text-brand hover:text-brand-hover font-medium"
                >
                  清空筛选
                </button>
              )}
            </div>
          </section>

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
                const lowStock = d.stock > 0 && d.stock <= 5;
                const vis = getCategoryVisual(d.category);
                const CatIcon = vis.icon;
                const {whole, frac} = splitPrice(d.price);

                return (
                  <article
                    key={d.id}
                    className={`editorial-card p-4 sm:p-5 flex flex-col justify-between gap-4 transition-shadow duration-200 ${
                      sellable
                        ? 'hover:border-stone-hover hover:shadow-lift'
                        : 'opacity-70 bg-ivory'
                    }`}
                  >
                    <div className="flex items-start gap-3.5">
                      <div
                        className={`w-14 h-14 rounded-2xl border flex flex-col items-center justify-center shrink-0 ${vis.bg}`}
                      >
                        <CatIcon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`text-xs font-medium ${vis.accent}`}>{d.category}</span>
                          <span className="text-stone-hover">·</span>
                          <span className="text-xs text-ink-muted tabular">
                            {d.stock === 0 ? (
                              <span className="text-crimson font-medium">已售罄</span>
                            ) : !asBool(d.shelf) ? (
                              <span>暂已下架</span>
                            ) : lowStock ? (
                              <span className="text-amberwarm font-medium">仅剩 {d.stock} 份</span>
                            ) : (
                              <span>余 {d.stock} 份</span>
                            )}
                          </span>
                        </div>
                        <h3 className="mt-1 text-base font-semibold text-ink leading-snug">
                          {d.name}
                        </h3>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-stone-subtle h-11">
                      <div className="flex items-baseline tabular text-ink">
                        <span className="text-xs font-semibold text-brand-deep mr-0.5">¥</span>
                        <span className="text-xl font-bold tracking-tight">{whole}</span>
                        <span className="text-xs font-medium text-ink-muted">.{frac}</span>
                      </div>

                      <div className="h-9 flex items-center">
                        {!sellable ? (
                          <span className="text-xs font-medium text-ink-muted px-3 py-1.5 rounded-xl bg-parchment">
                            暂不可售
                          </span>
                        ) : qty > 0 ? (
                          <div className="inline-flex items-center h-9 rounded-xl border border-brand-border bg-brand-soft/45 px-1 gap-1">
                            <button
                              type="button"
                              onClick={() => handleDishQtyChange(d, qty - 1)}
                              className="w-7 h-7 rounded-lg bg-white text-brand-deep hover:bg-brand-soft active:scale-95 flex items-center justify-center transition-transform"
                              aria-label="减少一份"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-7 text-center text-sm font-semibold text-brand-deep tabular select-none">
                              {qty}
                            </span>
                            <button
                              type="button"
                              disabled={qty >= Math.min(99, d.stock)}
                              onClick={() => handleDishQtyChange(d, qty + 1)}
                              className="w-7 h-7 rounded-lg bg-brand text-white hover:bg-brand-hover active:scale-95 flex items-center justify-center transition-transform disabled:opacity-35"
                              aria-label="增加一份"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleDishQtyChange(d, 1)}
                            className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-semibold bg-brand-soft text-brand-deep border border-brand-border/80 hover:bg-[#FADFD4] active:scale-95 transition-all"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>加入</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Desktop Sticky Shopping Bag */}
        <aside className="hidden xl:block sticky top-24">
          <div className="editorial-card overflow-hidden">
            <div className="px-5 py-4 bg-parchment/60 border-b border-stone-line flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-brand" />
                <h3 className="text-sm font-semibold text-ink">单店购物袋</h3>
              </div>
              {cartCount > 0 && (
                <span className="rounded-full bg-brand text-white text-xs font-semibold px-2.5 py-0.5 tabular">
                  {cartCount} 份
                </span>
              )}
            </div>

            {cart.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <div className="w-11 h-11 rounded-2xl bg-parchment text-ink-muted mx-auto flex items-center justify-center mb-3">
                  <ShoppingBag className="w-5 h-5" />
                </div>
                <p className="text-sm font-medium text-ink">购物袋还是空的</p>
                <p className="text-xs text-ink-muted mt-1">点击左侧菜品「+ 加入」即可点餐</p>
              </div>
            ) : (
              <div className="p-5 space-y-4">
                <div className="flex items-center justify-between text-xs pb-2 border-b border-dashed border-stone-line">
                  <span className="text-ink-muted">已选店铺</span>
                  <span className="font-semibold text-ink">{cart[0].shop_name}</span>
                </div>

                <ul className="divide-y divide-stone-subtle max-h-[320px] overflow-y-auto -mx-1 px-1">
                  {cart.map((item) => (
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
                          onClick={() => handleDishQtyChange(item, item.quantity - 1)}
                          className="w-7 h-7 rounded-lg border border-stone-line hover:bg-parchment active:scale-95 flex items-center justify-center text-ink-secondary transition-transform"
                          aria-label="减少"
                        >
                          {item.quantity === 1 ? (
                            <Trash2 className="w-3.5 h-3.5 text-crimson" />
                          ) : (
                            <Minus className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <span className="w-6 text-center text-xs font-semibold tabular select-none">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={item.quantity >= Math.min(99, item.stock)}
                          onClick={() => handleDishQtyChange(item, item.quantity + 1)}
                          className="w-7 h-7 rounded-lg border border-stone-line hover:bg-parchment active:scale-95 flex items-center justify-center text-ink-secondary transition-transform disabled:opacity-35"
                          aria-label="增加"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>

                <div className="pt-3 border-t border-dashed border-stone-line space-y-1.5 text-xs">
                  <div className="flex justify-between text-ink-secondary">
                    <span>商品小计</span>
                    <span className="tabular">{formatMoney(cartSubtotal)}</span>
                  </div>
                  <div className="flex justify-between text-ink-secondary">
                    <span>预计配送费</span>
                    <span className="tabular">{formatMoney(cartFee)}</span>
                  </div>
                  <div className="flex justify-between items-baseline text-sm font-bold text-ink pt-2">
                    <span>预计合计</span>
                    <span className="text-lg tabular text-brand-deep">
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
              <div className="text-xs text-white/70 truncate">
                {cart.length
                  ? `${cart[0].shop_name} · 含配送费 ${formatMoney(cartFee)}`
                  : '挑选心仪菜品'}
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
