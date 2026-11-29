import {CheckCircle2, MapPin, Pencil, Plus, Trash2} from 'lucide-react';
import {shopCoversRegion} from '../../lib/format';
import type {Address} from '../../types/api';

export function AddressSection({
  addresses,
  selectedAddressId,
  cartHasItems,
  currentAreas,
  onSelect,
  onAdd,
  onEdit,
  onDelete,
}: {
  addresses: Address[];
  selectedAddressId: number | null;
  cartHasItems: boolean;
  currentAreas: string;
  onSelect: (id: number) => void;
  onAdd: () => void;
  onEdit: (addr: Address) => void;
  onDelete: (addr: Address) => void;
}) {
  return (
    <section className="editorial-card p-5">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-base font-semibold text-ink">收货地址</h2>
          <p className="text-xs text-ink-muted mt-0.5">
            {cartHasItems ? `当前店铺服务区：${currentAreas}` : '管理您的常用收货地址'}
          </p>
        </div>
        <button type="button" onClick={onAdd} className="btn-soft btn-sm">
          <Plus className="w-3.5 h-3.5" />
          <span>新增地址</span>
        </button>
      </div>

      {addresses.length === 0 ? (
        <div className="rounded-xl border border-dashed border-stone-hover p-6 text-center text-sm text-ink-muted">
          暂无收货地址，请先新增一条配送地址。
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="收货地址">
          {addresses.map((addr) => {
            const selected = addr.id === selectedAddressId;
            const covered = !cartHasItems || shopCoversRegion(currentAreas, addr.region);
            return (
              <div
                key={addr.id}
                onClick={() => onSelect(addr.id)}
                role="radio"
                aria-checked={selected}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect(addr.id);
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
                    {cartHasItems && (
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
                      <strong className="font-medium text-ink">{addr.region}</strong> {addr.detail}
                    </span>
                  </p>
                </div>

                <div
                  className="flex items-center justify-end gap-1 pt-2 border-t border-stone-subtle"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => onEdit(addr)}
                    className="btn-ghost btn-sm px-2.5"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>编辑</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(addr)}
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
  );
}
