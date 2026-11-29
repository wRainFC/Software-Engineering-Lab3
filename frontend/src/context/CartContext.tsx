import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {api, ApiError, isAbortError} from '../lib/api';
import {normalizeCartItem, type RawCartItem} from '../lib/normalizers';
import type {CartItem, ShopStatus} from '../types/api';
import {useAuth} from './AuthContext';
import {useDialog} from './DialogContext';
import {useToast} from './ToastContext';

export interface CartDishInput {
  id: number;
  shop_id: number;
  name: string;
  price: number;
  stock: number;
  shelf: boolean;
  fee: number;
  shop_name: string;
  shop_status: ShopStatus;
  areas?: string;
}

interface SyncTask {
  targetQty: number;
  replace: boolean;
  running: boolean;
  callbacks: Set<() => void>;
}

interface CartContextValue {
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  cartFee: number;
  syncing: boolean;
  refreshCart: (signal?: AbortSignal) => Promise<CartItem[]>;
  setDishQuantity: (
    dish: CartDishInput,
    nextQty: number,
    options?: {areas?: string; onSynced?: () => void},
  ) => Promise<boolean>;
  flushCartSync: () => Promise<void>;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({children}: {children: ReactNode}) {
  const {actor, sessionEpoch} = useAuth();
  const {notify} = useToast();
  const {confirm} = useDialog();

  const [cart, setCart] = useState<CartItem[]>([]);
  const [syncingCount, setSyncingCount] = useState(0);

  const cartRef = useRef<CartItem[]>(cart);
  cartRef.current = cart;

  const epochRef = useRef(sessionEpoch);
  epochRef.current = sessionEpoch;

  const syncQueueRef = useRef<Map<number, SyncTask>>(new Map());
  const inflightRef = useRef<Map<number, Promise<void>>>(new Map());

  const isCustomer = actor?.role === 'CUSTOMER';

  const refreshCart = useCallback(
    async (signal?: AbortSignal): Promise<CartItem[]> => {
      if (!isCustomer) {
        setCart([]);
        return [];
      }
      const epoch = epochRef.current;
      const raw = await api<RawCartItem[]>('/cart', 'GET', undefined, {signal});
      const normalized = raw.map(normalizeCartItem);
      if (!signal?.aborted && epochRef.current === epoch) {
        setCart(normalized);
      }
      return normalized;
    },
    [isCustomer],
  );

  // Reset cart state & load initial cart on customer login / session switch
  useEffect(() => {
    syncQueueRef.current.clear();
    inflightRef.current.clear();
    setSyncingCount(0);

    if (!isCustomer) {
      setCart([]);
      return;
    }

    const controller = new AbortController();
    refreshCart(controller.signal).catch((err) => {
      if (!isAbortError(err)) {
        // Silent on background init; active pages also fetch and report errors if needed.
        console.error(err);
      }
    });
    return () => controller.abort();
  }, [isCustomer, sessionEpoch, refreshCart]);

  const flushDishSync = useCallback(
    (dishId: number): Promise<void> => {
      const existingPromise = inflightRef.current.get(dishId);
      if (existingPromise) return existingPromise;

      const queue = syncQueueRef.current;
      const task = queue.get(dishId);
      if (!task || task.running) return Promise.resolve();

      task.running = true;
      const epoch = epochRef.current;
      setSyncingCount((c) => c + 1);

      const runner = (async () => {
        try {
          while (true) {
            if (epochRef.current !== epoch) break;

            const qtyToSend = task.targetQty;
            const replaceToSend = task.replace;
            task.replace = false;

            try {
              await api('/cart/' + dishId, 'POST', {quantity: qtyToSend, replace: replaceToSend});
            } catch (err) {
              if (epochRef.current !== epoch) break;

              if (err instanceof ApiError && err.data?.code === 'SWITCH_SHOP') {
                const ok = await confirm({
                  title: '切换店铺将清空当前购物袋',
                  description: '单笔订单仅支持同一家店铺，是否清空原购物袋并加入该菜品？',
                  confirmLabel: '清空并加入',
                  danger: true,
                });
                if (epochRef.current !== epoch) break;
                if (ok) {
                  try {
                    await api('/cart/' + dishId, 'POST', {quantity: qtyToSend, replace: true});
                    notify('已切换店铺并更新购物袋', 'success');
                  } catch (retryErr) {
                    notify(retryErr instanceof Error ? retryErr.message : '更新购物袋失败', 'error');
                  }
                }
                await refreshCart().catch(() => {});
                break;
              }

              notify(err instanceof Error ? err.message : '更新购物袋失败', 'error');
              await refreshCart().catch(() => {});
              break;
            }

            if (task.targetQty === qtyToSend && !task.replace) {
              break;
            }
          }

          if (epochRef.current === epoch) {
            for (const cb of task.callbacks) {
              cb();
            }
          }
        } finally {
          queue.delete(dishId);
          inflightRef.current.delete(dishId);
          setSyncingCount((c) => Math.max(0, c - 1));
        }
      })();

      inflightRef.current.set(dishId, runner);
      return runner;
    },
    [confirm, notify, refreshCart],
  );

  const applyOptimistic = useCallback(
    (dish: CartDishInput, clamped: number, replace: boolean, areas?: string, onSynced?: () => void) => {
      setCart((prev) => {
        const base = replace ? [] : prev;
        if (clamped === 0) {
          return base.filter((i) => i.id !== dish.id);
        }
        const exists = base.find((i) => i.id === dish.id);
        if (exists) {
          return base.map((i) => (i.id === dish.id ? {...i, quantity: clamped} : i));
        }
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
            areas: areas ?? dish.areas ?? '',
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
        if (onSynced) existingTask.callbacks.add(onSynced);
      } else {
        const callbacks = new Set<() => void>();
        if (onSynced) callbacks.add(onSynced);
        queue.set(dish.id, {targetQty: clamped, replace, running: false, callbacks});
      }
      void flushDishSync(dish.id);
    },
    [flushDishSync],
  );

  const setDishQuantity = useCallback(
    async (
      dish: CartDishInput,
      nextQty: number,
      options?: {areas?: string; onSynced?: () => void},
    ): Promise<boolean> => {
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
        if (!ok) return false;
        applyOptimistic(dish, clamped, true, options?.areas, options?.onSynced);
        notify('已切换店铺并更新购物袋', 'success');
        return true;
      }

      applyOptimistic(dish, clamped, false, options?.areas, options?.onSynced);
      return true;
    },
    [applyOptimistic, confirm, notify],
  );

  const flushCartSync = useCallback(async () => {
    while (inflightRef.current.size > 0) {
      await Promise.all(Array.from(inflightRef.current.values()));
    }
  }, []);

  const cartCount = useMemo(() => cart.reduce((sum, i) => sum + i.quantity, 0), [cart]);
  const cartSubtotal = useMemo(
    () => cart.reduce((sum, i) => sum + i.quantity * i.price, 0),
    [cart],
  );
  const cartFee = cart[0]?.fee ?? 0;

  const value = useMemo<CartContextValue>(
    () => ({
      cart,
      cartCount,
      cartSubtotal,
      cartFee,
      syncing: syncingCount > 0,
      refreshCart,
      setDishQuantity,
      flushCartSync,
    }),
    [cart, cartCount, cartSubtotal, cartFee, syncingCount, refreshCart, setDishQuantity, flushCartSync],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
