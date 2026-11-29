import {ArrowRight, Minus, Plus, ShoppingBag, Trash2} from 'lucide-react';
import {formatMoney} from '../../lib/format';
import type {CartItem} from '../../types/api';

export function ShoppingBagPanel({
  cart,
  cartCount,
  cartSubtotal,
  cartFee,
  syncing,
  onQuantityChange,
  onCheckout,
}: {
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  cartFee: number;
  syncing: boolean;
  onQuantityChange: (item: CartItem, nextQty: number) => void;
  onCheckout: () => void;
}) {
  return (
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
                      onClick={() => onQuantityChange(item, item.quantity - 1)}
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
                      onClick={() => onQuantityChange(item, item.quantity + 1)}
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
              disabled={syncing}
              onClick={onCheckout}
              className="btn-primary btn-lg w-full"
            >
              <span>{syncing ? '正在同步购物袋…' : '去结算'}</span>
              {!syncing && <ArrowRight className="w-4 h-4" />}
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}

export function MobileCheckoutBar({
  cart,
  cartCount,
  cartSubtotal,
  cartFee,
  syncing,
  onCheckout,
}: {
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  cartFee: number;
  syncing: boolean;
  onCheckout: () => void;
}) {
  return (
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
          disabled={syncing}
          onClick={onCheckout}
          className="btn-primary btn-sm shrink-0"
        >
          <span>{syncing ? '同步中…' : '去结算'}</span>
          {!syncing && <ArrowRight className="w-3.5 h-3.5" />}
        </button>
      </div>
    </div>
  );
}
