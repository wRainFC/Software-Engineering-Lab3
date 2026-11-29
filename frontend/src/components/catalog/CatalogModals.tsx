import {useEffect, useState, type FormEvent} from 'react';
import {Modal} from '../../context/DialogContext';
import {useToast} from '../../context/ToastContext';
import {api} from '../../lib/api';
import {centsToYuanString, parseYuanToCents} from '../../lib/format';
import type {Dish, Shop} from '../../types/api';

export function ShopFormModal({
  editingShop,
  onClose,
  onSaved,
}: {
  editingShop: Partial<Shop> | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const {notify} = useToast();
  const [form, setForm] = useState({
    name: '',
    phone: '',
    areas: '',
    feeYuan: '0',
    status: 'OPEN',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editingShop) return;
    setForm({
      name: editingShop.name ?? '',
      phone: editingShop.phone ?? '',
      areas: editingShop.areas ?? '',
      feeYuan: centsToYuanString(editingShop.fee ?? 0) || '0',
      status: editingShop.status === 'PAUSED' ? 'PAUSED' : 'OPEN',
    });
  }, [editingShop]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const name = form.name.trim();
    const phone = form.phone.trim();
    const areas = form.areas.trim();
    if (!name || !phone || !areas) {
      notify('请完整填写店名、联系电话与服务区域', 'warning');
      return;
    }
    const fee = parseYuanToCents(form.feeYuan);
    if (fee === null || fee < 0) {
      notify('配送费格式有误，请输入非负金额（元，最多两位小数）', 'warning');
      return;
    }
    setSaving(true);
    try {
      const path = editingShop?.id ? '/shops/' + editingShop.id : '/shops';
      await api(path, 'POST', {
        name,
        phone,
        areas,
        fee,
        status: form.status,
        version: editingShop?.version ?? 0,
      });
      onClose();
      notify(editingShop?.id ? '店铺信息已更新' : '新店铺已创建', 'success');
      await onSaved();
    } catch (err) {
      notify(err instanceof Error ? err.message : '保存店铺失败', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={editingShop !== null}
      title={editingShop?.id ? '编辑店铺信息' : '新增店铺'}
      onClose={onClose}
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-ink-secondary mb-1.5">店名</label>
          <input
            type="text"
            required
            maxLength={100}
            className="editorial-input"
            value={form.name}
            onChange={(e) => setForm((f) => ({...f, name: e.target.value}))}
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1.5">联系电话</label>
            <input
              type="tel"
              required
              className="editorial-input tabular"
              value={form.phone}
              onChange={(e) => setForm((f) => ({...f, phone: e.target.value}))}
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
              value={form.feeYuan}
              onChange={(e) => setForm((f) => ({...f, feeYuan: e.target.value}))}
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
            value={form.areas}
            onChange={(e) => setForm((f) => ({...f, areas: e.target.value}))}
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-ink-secondary mb-1.5">营业状态</label>
          <select
            className="editorial-input"
            value={form.status}
            onChange={(e) => setForm((f) => ({...f, status: e.target.value}))}
          >
            <option value="OPEN">营业中</option>
            <option value="PAUSED">暂停营业</option>
          </select>
        </div>
        <div className="flex justify-end gap-2.5 pt-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            取消
          </button>
          <button type="submit" disabled={saving} className="btn-primary">
            {saving ? '保存中…' : '保存店铺'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function DishFormModal({
  editingDish,
  onClose,
  onSaved,
}: {
  editingDish: {shopId: number; dish?: Dish} | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const {notify} = useToast();
  const [form, setForm] = useState({
    name: '',
    category: '',
    priceYuan: '',
    stock: '10',
    shelf: '1',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editingDish) return;
    const {dish} = editingDish;
    setForm({
      name: dish?.name ?? '',
      category: dish?.category ?? '',
      priceYuan: dish ? centsToYuanString(dish.price) : '',
      stock: String(dish?.stock ?? 10),
      shelf: dish && !dish.shelf ? '0' : '1',
    });
  }, [editingDish]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingDish) return;
    const name = form.name.trim();
    const category = form.category.trim();
    if (!name || !category) {
      notify('请填写菜名与分类', 'warning');
      return;
    }
    const price = parseYuanToCents(form.priceYuan);
    if (price === null || price < 1 || price > 99999) {
      notify('单价范围应为 ¥0.01 至 ¥999.99', 'warning');
      return;
    }
    const stockText = form.stock.trim();
    if (!/^\d+$/.test(stockText)) {
      notify('库存应为 0 至 9999 的整数', 'warning');
      return;
    }
    const stock = Number(stockText);
    if (!Number.isInteger(stock) || stock < 0 || stock > 9999) {
      notify('库存应为 0 至 9999 的整数', 'warning');
      return;
    }
    setSaving(true);
    try {
      const {shopId, dish} = editingDish;
      const path = `/shops/${shopId}/dishes${dish ? '/' + dish.id : ''}`;
      await api(path, 'POST', {
        name,
        category,
        price,
        stock,
        shelf: form.shelf === '1',
        version: dish?.version ?? 0,
      });
      onClose();
      notify(dish ? '菜品已更新' : '菜品已新增', 'success');
      await onSaved();
    } catch (err) {
      notify(err instanceof Error ? err.message : '保存菜品失败', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={editingDish !== null}
      title={editingDish?.dish ? '编辑菜品' : '新增菜品'}
      onClose={onClose}
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1.5">菜名</label>
            <input
              type="text"
              required
              maxLength={100}
              className="editorial-input"
              value={form.name}
              onChange={(e) => setForm((f) => ({...f, name: e.target.value}))}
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
              value={form.category}
              onChange={(e) => setForm((f) => ({...f, category: e.target.value}))}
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
              value={form.priceYuan}
              onChange={(e) => setForm((f) => ({...f, priceYuan: e.target.value}))}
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
              value={form.stock}
              onChange={(e) => setForm((f) => ({...f, stock: e.target.value}))}
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-ink-secondary mb-1.5">销售状态</label>
          <select
            className="editorial-input"
            value={form.shelf}
            onChange={(e) => setForm((f) => ({...f, shelf: e.target.value}))}
          >
            <option value="1">上架</option>
            <option value="0">下架</option>
          </select>
        </div>
        <div className="flex justify-end gap-2.5 pt-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            取消
          </button>
          <button type="submit" disabled={saving} className="btn-primary">
            {saving ? '保存中…' : '保存菜品'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
