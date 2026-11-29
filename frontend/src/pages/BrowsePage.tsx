import {Search, SlidersHorizontal, Store, UtensilsCrossed} from 'lucide-react';
import {useMemo, useState, type FormEvent} from 'react';
import {DishCard} from '../components/browse/DishCard';
import {ShopSelector} from '../components/browse/ShopSelector';
import {MobileCheckoutBar, ShoppingBagPanel} from '../components/browse/ShoppingBagPanel';
import {EmptyState, PageSkeleton} from '../components/EmptyState';
import {useCart} from '../context/CartContext';
import {useToast} from '../context/ToastContext';
import {useAsyncResource} from '../hooks/useAsyncResource';
import {api, qs} from '../lib/api';
import {parseYuanToCents} from '../lib/format';
import {normalizeDish, type RawDish} from '../lib/normalizers';
import type {Dish, Shop} from '../types/api';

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
  const {cart, cartCount, cartSubtotal, cartFee, syncing, refreshCart, setDishQuantity, flushCartSync} =
    useCart();

  const [selectedShopId, setSelectedShopId] = useState<number | null>(null);
  const [allCategories, setAllCategories] = useState<string[]>([]);
  const [draft, setDraft] = useState<BrowseFilter>(EMPTY_FILTER);
  const [applied, setApplied] = useState<BrowseFilter>(EMPTY_FILTER);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const {data: shopsData, initialLoading} = useAsyncResource<Shop[]>(
    async (signal) => {
      const [shopRows] = await Promise.all([
        api<Shop[]>('/shops', 'GET', undefined, {signal}),
        refreshCart(signal),
      ]);
      return shopRows;
    },
    [refreshSignal, refreshCart],
    {
      errorMessage: '加载店铺失败',
      onBusyChange,
      onSuccess: (shopRows) => {
        setSelectedShopId((prev) =>
          prev && shopRows.some((s) => s.id === prev) ? prev : (shopRows[0]?.id ?? null),
        );
      },
    },
  );

  const shops = shopsData ?? [];

  const {data: dishesData} = useAsyncResource<Dish[]>(
    async (signal) => {
      if (!selectedShopId) return [];
      const min = applied.minYuan.trim() ? parseYuanToCents(applied.minYuan) : undefined;
      const max = applied.maxYuan.trim() ? parseYuanToCents(applied.maxYuan) : undefined;
      const query = qs({
        shop: selectedShopId,
        keyword: applied.keyword.trim(),
        category: applied.category.trim(),
        min,
        max,
        sellable: applied.sellable,
        status: applied.status,
      });
      const raw = await api<RawDish[]>('/dishes?' + query, 'GET', undefined, {signal});
      return raw.map(normalizeDish);
    },
    [selectedShopId, applied, refreshSignal],
    {
      enabled: selectedShopId !== null,
      errorMessage: '加载菜品失败',
      onBusyChange,
      onSuccess: (rows) => {
        if (
          !applied.category &&
          !applied.keyword &&
          !applied.minYuan &&
          !applied.maxYuan &&
          !applied.sellable &&
          !applied.status
        ) {
          setAllCategories(Array.from(new Set(rows.map((d) => d.category).filter(Boolean))));
        }
      },
    },
  );

  const dishes = dishesData ?? [];

  const currentShop = useMemo(
    () => shops.find((s) => s.id === selectedShopId) ?? shops[0] ?? null,
    [shops, selectedShopId],
  );

  const cartMap = useMemo(() => {
    const m = new Map<number, number>();
    for (const item of cart) m.set(item.id, item.quantity);
    return m;
  }, [cart]);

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

  const applyCategoryPill = (category: string) => {
    setDraft((d) => ({...d, category}));
    setApplied((prev) => ({...prev, category}));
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

  const goCheckout = async () => {
    await flushCartSync();
    onGo('checkout');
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
      <ShopSelector shops={shops} selectedShopId={currentShop.id} onSelect={selectShop} />

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-6 items-start">
        <div className="space-y-4 min-w-0">
          <section className="editorial-card overflow-hidden">
            <form onSubmit={applyFilter} className="p-4 sm:p-5 border-b border-stone-subtle">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <h2 className="font-serif text-lg font-bold text-ink">
                    {currentShop.name} · 菜单
                  </h2>
                  <span className="text-xs text-ink-muted tabular">{dishes.length} 道菜品</span>
                </div>

                <div className="flex items-center gap-2 w-full md:w-auto shrink-0">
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
                </div>
              </div>

              {showAdvanced && (
                <div className="mt-4 pt-4 border-t border-stone-subtle grid grid-cols-1 sm:grid-cols-2 md:grid-cols-6 gap-3 items-end">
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
                  <button type="submit" className="btn-soft h-9 text-xs">
                    应用筛选
                  </button>
                </div>
              )}
            </form>

            {/* Category Pills Bar */}
            <div className="px-4 sm:px-5 py-3 bg-canvas/70 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => applyCategoryPill('')}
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
                      onClick={() => applyCategoryPill(on ? '' : cat)}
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
              {dishes.map((dish) => {
                const shopAreas =
                  shops.find((s) => s.id === dish.shop_id)?.areas ?? currentShop.areas;
                return (
                  <DishCard
                    key={dish.id}
                    dish={dish}
                    qty={cartMap.get(dish.id) ?? 0}
                    onQuantityChange={(nextQty) =>
                      void setDishQuantity(dish, nextQty, {areas: shopAreas})
                    }
                  />
                );
              })}
            </div>
          )}
        </div>

        <ShoppingBagPanel
          cart={cart}
          cartCount={cartCount}
          cartSubtotal={cartSubtotal}
          cartFee={cartFee}
          syncing={syncing}
          onQuantityChange={(item, nextQty) => void setDishQuantity(item, nextQty)}
          onCheckout={() => void goCheckout()}
        />
      </div>

      <MobileCheckoutBar
        cart={cart}
        cartCount={cartCount}
        cartSubtotal={cartSubtotal}
        cartFee={cartFee}
        syncing={syncing}
        onCheckout={() => void goCheckout()}
      />
    </div>
  );
}
