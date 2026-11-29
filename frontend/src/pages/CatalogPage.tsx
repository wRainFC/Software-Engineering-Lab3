import {MapPin, Pencil, Phone, Plus, Store, UtensilsCrossed} from 'lucide-react';
import {useState} from 'react';
import {DishFormModal, ShopFormModal} from '../components/catalog/CatalogModals';
import {EmptyState, PageSkeleton} from '../components/EmptyState';
import {StatusBadge} from '../components/StatusBadge';
import {useAsyncResource} from '../hooks/useAsyncResource';
import {api} from '../lib/api';
import {formatMoney, splitAreas} from '../lib/format';
import {normalizeDish, type RawDish} from '../lib/normalizers';
import type {Dish, Shop} from '../types/api';

interface CatalogPayload {
  shops: Shop[];
  dishes: Dish[];
}

export function CatalogPage({
  refreshSignal,
  onBusyChange,
}: {
  refreshSignal: number;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [editingShop, setEditingShop] = useState<Partial<Shop> | null>(null);
  const [editingDish, setEditingDish] = useState<{shopId: number; dish?: Dish} | null>(null);

  const {data, initialLoading, reload} = useAsyncResource<CatalogPayload>(
    async (signal) => {
      const [shops, rawDishes] = await Promise.all([
        api<Shop[]>('/shops', 'GET', undefined, {signal}),
        api<RawDish[]>('/dishes', 'GET', undefined, {signal}),
      ]);
      return {shops, dishes: rawDishes.map(normalizeDish)};
    },
    [refreshSignal],
    {
      errorMessage: '加载店铺与菜品失败',
      onBusyChange,
    },
  );

  const shops = data?.shops ?? [];
  const dishes = data?.dishes ?? [];

  if (initialLoading) return <PageSkeleton cards={2} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-secondary">
          管理名下门店营业状态、服务区域、固定配送费及菜品库存与定价。
        </p>
        <button type="button" onClick={() => setEditingShop({})} className="btn-primary">
          <Plus className="w-4 h-4" />
          <span>新增店铺</span>
        </button>
      </div>

      {shops.length === 0 ? (
        <EmptyState
          icon={<Store className="w-5 h-5" />}
          title="还没有创建店铺"
          description="点击「新增店铺」开设第一家门店并上架菜品。"
          action={
            <button type="button" onClick={() => setEditingShop({})} className="btn-primary btn-sm">
              新增店铺
            </button>
          }
        />
      ) : (
        <div className="space-y-6">
          {shops.map((shop) => {
            const items = dishes.filter((d) => d.shop_id === shop.id);
            const areas = splitAreas(shop.areas);
            return (
              <section key={shop.id} className="editorial-card overflow-hidden">
                <div className="p-5 bg-parchment/50 border-b border-stone-line flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="font-serif text-lg font-bold text-ink">{shop.name}</h2>
                      <StatusBadge code={shop.status} />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-secondary">
                      <span className="inline-flex items-center gap-1 tabular">
                        <Phone className="w-3.5 h-3.5 text-ink-muted" />
                        {shop.phone}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-ink-muted" />
                        {areas.join('、')}
                      </span>
                      <span className="tabular">
                        配送费 <strong className="text-ink">{formatMoney(shop.fee)}</strong>
                      </span>
                    </div>
                    {shop.reason && (
                      <p className="text-xs text-crimson bg-crimson-soft border border-crimson-border rounded-lg px-2.5 py-1 inline-block mt-1">
                        平台关店说明：{shop.reason}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {shop.status !== 'CLOSED' && (
                      <button
                        type="button"
                        onClick={() => setEditingShop(shop)}
                        className="btn-secondary btn-sm"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>编辑店铺</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setEditingDish({shopId: shop.id})}
                      className="btn-soft btn-sm"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>新增菜品</span>
                    </button>
                  </div>
                </div>

                {items.length === 0 ? (
                  <div className="p-8 text-center text-sm text-ink-muted flex flex-col items-center gap-2">
                    <UtensilsCrossed className="w-5 h-5 text-ink-muted" />
                    <span>该店铺暂未上架菜品</span>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-canvas text-xs text-ink-muted">
                        <tr>
                          <th className="text-left font-medium px-5 py-3">菜品名称</th>
                          <th className="text-left font-medium px-4 py-3">分类</th>
                          <th className="text-right font-medium px-4 py-3">单价</th>
                          <th className="text-right font-medium px-4 py-3">可售库存</th>
                          <th className="text-left font-medium px-4 py-3">销售状态</th>
                          <th className="text-right font-medium px-5 py-3">操作</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-subtle">
                        {items.map((d) => {
                          const low = d.stock > 0 && d.stock <= 5;
                          return (
                            <tr key={d.id} className="hover:bg-canvas/70 transition-colors">
                              <td className="px-5 py-3 font-medium text-ink">{d.name}</td>
                              <td className="px-4 py-3">
                                <span className="rounded-md bg-parchment px-2 py-0.5 text-xs text-ink-secondary">
                                  {d.category}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right font-semibold text-ink tabular">
                                {formatMoney(d.price)}
                              </td>
                              <td className="px-4 py-3 text-right tabular">
                                <span
                                  className={
                                    d.stock === 0
                                      ? 'text-crimson font-semibold'
                                      : low
                                        ? 'text-amberwarm font-semibold'
                                        : 'text-ink'
                                  }
                                >
                                  {d.stock}
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                <StatusBadge
                                  code={d.shelf ? 'OPEN' : 'PAUSED'}
                                  text={d.shelf ? '上架' : '下架'}
                                />
                              </td>
                              <td className="px-5 py-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => setEditingDish({shopId: shop.id, dish: d})}
                                  className="btn-secondary btn-sm"
                                >
                                  编辑
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      <ShopFormModal
        editingShop={editingShop}
        onClose={() => setEditingShop(null)}
        onSaved={async () => {
          await reload();
        }}
      />

      <DishFormModal
        editingDish={editingDish}
        onClose={() => setEditingDish(null)}
        onSaved={async () => {
          await reload();
        }}
      />
    </div>
  );
}
