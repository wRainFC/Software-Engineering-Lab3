import {MapPin, Pencil, Phone, Plus, Store, UtensilsCrossed} from 'lucide-react';
import {useCallback, useEffect, useState, type FormEvent} from 'react';
import {EmptyState, PageSkeleton} from '../components/EmptyState';
import {StatusBadge} from '../components/StatusBadge';
import {Modal} from '../context/DialogContext';
import {useToast} from '../context/ToastContext';
import {api} from '../lib/api';
import {
  asBool,
  centsToYuanString,
  formatMoney,
  parseYuanToCents,
  splitAreas,
} from '../lib/format';
import type {Dish, Shop} from '../types/api';

export function CatalogPage({
  refreshSignal,
  onBusyChange,
}: {
  refreshSignal: number;
  onBusyChange?: (busy: boolean) => void;
}) {
  const {notify} = useToast();

  const [shops, setShops] = useState<Shop[]>([]);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);

  // Shop modal
  const [editingShop, setEditingShop] = useState<Partial<Shop> | null>(null);
  const [shopForm, setShopForm] = useState({
    name: '',
    phone: '',
    areas: '',
    feeYuan: '0',
    status: 'OPEN',
  });
  const [savingShop, setSavingShop] = useState(false);

  // Dish modal
  const [editingDish, setEditingDish] = useState<{shopId: number; dish?: Dish} | null>(null);
  const [dishForm, setDishForm] = useState({
    name: '',
    category: '',
    priceYuan: '',
    stock: '0',
    shelf: '1',
  });
  const [savingDish, setSavingDish] = useState(false);

  const loadData = useCallback(async () => {
    const [shopRows, dishRows] = await Promise.all([
      api<Shop[]>('/shops'),
      api<Dish[]>('/dishes'),
    ]);
    setShops(shopRows);
    setDishes(dishRows);
  }, []);

  useEffect(() => {
    let active = true;
    onBusyChange?.(true);
    loadData()
      .catch((e) => {
        if (active) notify(e instanceof Error ? e.message : '加载店铺与菜品失败', 'error');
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

  const openShopModal = (shop?: Shop) => {
    setEditingShop(shop ?? {});
    setShopForm({
      name: shop?.name ?? '',
      phone: shop?.phone ?? '',
      areas: shop?.areas ?? '',
      feeYuan: centsToYuanString(shop?.fee ?? 0) || '0',
      status: shop?.status === 'PAUSED' ? 'PAUSED' : 'OPEN',
    });
  };

  const saveShop = async (e: FormEvent) => {
    e.preventDefault();
    const fee = parseYuanToCents(shopForm.feeYuan);
    if (fee === null || fee < 0) {
      notify('配送费格式有误，请输入非负金额（元，最多两位小数）', 'warning');
      return;
    }
    setSavingShop(true);
    try {
      const path = editingShop?.id ? '/shops/' + editingShop.id : '/shops';
      await api(path, 'POST', {
        name: shopForm.name.trim(),
        phone: shopForm.phone.trim(),
        areas: shopForm.areas.trim(),
        fee,
        status: shopForm.status,
        version: editingShop?.version ?? 0,
      });
      setEditingShop(null);
      notify(editingShop?.id ? '店铺信息已更新' : '新店铺已创建', 'success');
      await loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : '保存店铺失败', 'error');
    } finally {
      setSavingShop(false);
    }
  };

  const openDishModal = (shopId: number, dish?: Dish) => {
    setEditingDish({shopId, dish});
    setDishForm({
      name: dish?.name ?? '',
      category: dish?.category ?? '',
      priceYuan: dish ? centsToYuanString(dish.price) : '',
      stock: String(dish?.stock ?? 10),
      shelf: dish && !asBool(dish.shelf) ? '0' : '1',
    });
  };

  const saveDish = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingDish) return;
    const price = parseYuanToCents(dishForm.priceYuan);
    if (price === null || price < 1 || price > 99999) {
      notify('单价范围应为 ¥0.01 至 ¥999.99', 'warning');
      return;
    }
    const stock = Number(dishForm.stock);
    if (!Number.isInteger(stock) || stock < 0 || stock > 9999) {
      notify('库存应为 0 至 9999 的整数', 'warning');
      return;
    }
    setSavingDish(true);
    try {
      const {shopId, dish} = editingDish;
      const path = `/shops/${shopId}/dishes${dish ? '/' + dish.id : ''}`;
      await api(path, 'POST', {
        name: dishForm.name.trim(),
        category: dishForm.category.trim(),
        price,
        stock,
        shelf: dishForm.shelf === '1',
        version: dish?.version ?? 0,
      });
      setEditingDish(null);
      notify(dish ? '菜品已更新' : '菜品已新增', 'success');
      await loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : '保存菜品失败', 'error');
    } finally {
      setSavingDish(false);
    }
  };

  if (initialLoading) return <PageSkeleton cards={2} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-secondary">
          管理名下门店营业状态、服务区域、固定配送费及菜品库存与定价。
        </p>
        <button type="button" onClick={() => openShopModal()} className="btn-primary">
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
            <button type="button" onClick={() => openShopModal()} className="btn-primary btn-sm">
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
                        onClick={() => openShopModal(shop)}
                        className="btn-secondary btn-sm"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>编辑店铺</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openDishModal(shop.id)}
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
                          const onShelf = asBool(d.shelf);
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
                                  code={onShelf ? 'OPEN' : 'PAUSED'}
                                  text={onShelf ? '上架' : '下架'}
                                />
                              </td>
                              <td className="px-5 py-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => openDishModal(shop.id, d)}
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

      {/* Shop Modal */}
      <Modal
        open={editingShop !== null}
        title={editingShop?.id ? '编辑店铺信息' : '新增店铺'}
        onClose={() => setEditingShop(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={saveShop} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1.5">店名</label>
            <input
              type="text"
              required
              maxLength={100}
              className="editorial-input"
              value={shopForm.name}
              onChange={(e) => setShopForm((f) => ({...f, name: e.target.value}))}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                联系电话
              </label>
              <input
                type="tel"
                required
                className="editorial-input tabular"
                value={shopForm.phone}
                onChange={(e) => setShopForm((f) => ({...f, phone: e.target.value}))}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                固定配送费（元）
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                className="editorial-input tabular"
                placeholder="3.00"
                value={shopForm.feeYuan}
                onChange={(e) => setShopForm((f) => ({...f, feeYuan: e.target.value}))}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1.5">
              服务区域（以逗号分隔）
            </label>
            <input
              type="text"
              required
              maxLength={500}
              className="editorial-input"
              placeholder="如：仙林校区,仙林街道"
              value={shopForm.areas}
              onChange={(e) => setShopForm((f) => ({...f, areas: e.target.value}))}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1.5">营业状态</label>
            <select
              className="editorial-input"
              value={shopForm.status}
              onChange={(e) => setShopForm((f) => ({...f, status: e.target.value}))}
            >
              <option value="OPEN">营业中</option>
              <option value="PAUSED">暂停营业</option>
            </select>
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setEditingShop(null)}>
              取消
            </button>
            <button type="submit" disabled={savingShop} className="btn-primary">
              {savingShop ? '保存中…' : '保存店铺'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Dish Modal */}
      <Modal
        open={editingDish !== null}
        title={editingDish?.dish ? '编辑菜品' : '新增菜品'}
        onClose={() => setEditingDish(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={saveDish} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">菜名</label>
              <input
                type="text"
                required
                maxLength={100}
                className="editorial-input"
                value={dishForm.name}
                onChange={(e) => setDishForm((f) => ({...f, name: e.target.value}))}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">分类</label>
              <input
                type="text"
                required
                maxLength={80}
                className="editorial-input"
                placeholder="如：面食"
                value={dishForm.category}
                onChange={(e) => setDishForm((f) => ({...f, category: e.target.value}))}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                单价（元）
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                className="editorial-input tabular"
                placeholder="22.00"
                value={dishForm.priceYuan}
                onChange={(e) => setDishForm((f) => ({...f, priceYuan: e.target.value}))}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                可售库存（0–9999）
              </label>
              <input
                type="number"
                required
                min={0}
                max={9999}
                className="editorial-input tabular"
                value={dishForm.stock}
                onChange={(e) => setDishForm((f) => ({...f, stock: e.target.value}))}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1.5">销售状态</label>
            <select
              className="editorial-input"
              value={dishForm.shelf}
              onChange={(e) => setDishForm((f) => ({...f, shelf: e.target.value}))}
            >
              <option value="1">上架</option>
              <option value="0">下架</option>
            </select>
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setEditingDish(null)}>
              取消
            </button>
            <button type="submit" disabled={savingDish} className="btn-primary">
              {savingDish ? '保存中…' : '保存菜品'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
