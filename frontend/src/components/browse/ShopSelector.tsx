import {Check, MapPin, Phone} from 'lucide-react';
import {formatMoney, splitAreas} from '../../lib/format';
import type {Shop} from '../../types/api';
import {StatusBadge} from '../StatusBadge';

export function ShopSelector({
  shops,
  selectedShopId,
  onSelect,
}: {
  shops: Shop[];
  selectedShopId: number;
  onSelect: (shopId: number) => void;
}) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-ink">合作门店</h2>
        <span className="text-xs text-ink-muted tabular">共 {shops.length} 家</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {shops.map((shop) => {
          const active = shop.id === selectedShopId;
          const shopAreas = splitAreas(shop.areas);
          return (
            <button
              key={shop.id}
              type="button"
              onClick={() => onSelect(shop.id)}
              className={`group text-left rounded-2xl overflow-hidden border transition-all ${
                active
                  ? 'bg-white border-brand shadow-lift ring-1 ring-brand/20'
                  : 'bg-ivory border-stone-line hover:bg-white hover:border-stone-hover hover:shadow-card'
              }`}
            >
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
  );
}
