import {Coffee, Flame, Minus, Plus, Soup, Utensils} from 'lucide-react';
import type {Dish} from '../../types/api';

function getCategoryVisual(category: string) {
  if (/面|粉|汤|粥/.test(category)) {
    return {
      icon: Soup,
      bg: 'bg-brand-soft text-brand-hover border-brand-border',
      accent: 'text-brand-hover',
    };
  }
  if (/饮|茶|豆浆|咖啡|奶|汁/.test(category)) {
    return {
      icon: Coffee,
      bg: 'bg-sage-soft text-sage border-sage-border',
      accent: 'text-sage',
    };
  }
  if (/饭|盖|炒|烧|套餐/.test(category)) {
    return {
      icon: Flame,
      bg: 'bg-amberwarm-soft text-amberwarm border-amberwarm-border',
      accent: 'text-amberwarm',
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

export function DishCard({
  dish,
  qty,
  onQuantityChange,
}: {
  dish: Dish;
  qty: number;
  onQuantityChange: (nextQty: number) => void;
}) {
  const lowStock = dish.stock > 0 && dish.stock <= 5;
  const vis = getCategoryVisual(dish.category);
  const CatIcon = vis.icon;
  const {whole, frac} = splitPrice(dish.price);

  return (
    <article
      className={`editorial-card p-4 sm:p-5 flex flex-col justify-between gap-4 transition-shadow duration-200 ${
        dish.sellable ? 'hover:border-stone-hover hover:shadow-lift' : 'opacity-70 bg-ivory'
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
            <span className={`text-xs font-medium ${vis.accent}`}>{dish.category}</span>
            <span className="text-stone-hover">·</span>
            <span className="text-xs text-ink-muted tabular">
              {dish.stock === 0 ? (
                <span className="text-crimson font-medium">已售罄</span>
              ) : !dish.shelf ? (
                <span>暂已下架</span>
              ) : lowStock ? (
                <span className="text-amberwarm font-medium">仅剩 {dish.stock} 份</span>
              ) : (
                <span>余 {dish.stock} 份</span>
              )}
            </span>
          </div>
          <h3 className="mt-1 text-base font-semibold text-ink leading-snug">{dish.name}</h3>
        </div>
      </div>

      <div className="flex items-center justify-between pt-3 border-t border-stone-subtle h-11">
        <div className="flex items-baseline tabular text-ink">
          <span className="text-xs font-semibold text-brand-deep mr-0.5">¥</span>
          <span className="text-xl font-bold tracking-tight">{whole}</span>
          <span className="text-xs font-medium text-ink-muted">.{frac}</span>
        </div>

        <div className="h-9 flex items-center">
          {!dish.sellable ? (
            <span className="text-xs font-medium text-ink-muted px-3 py-1.5 rounded-xl bg-parchment">
              暂不可售
            </span>
          ) : qty > 0 ? (
            <div className="inline-flex items-center h-9 rounded-xl border border-brand-border bg-brand-soft/45 px-1 gap-1">
              <button
                type="button"
                onClick={() => onQuantityChange(qty - 1)}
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
                disabled={qty >= Math.min(99, dish.stock)}
                onClick={() => onQuantityChange(qty + 1)}
                className="w-7 h-7 rounded-lg bg-brand text-white hover:bg-brand-hover active:scale-95 flex items-center justify-center transition-transform disabled:opacity-35"
                aria-label="增加一份"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onQuantityChange(1)}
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
}
