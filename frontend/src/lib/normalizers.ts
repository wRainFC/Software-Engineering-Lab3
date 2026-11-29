import type {
  AdminUser,
  CartItem,
  Dish,
  OrderDetail,
  OrderSummary,
  RequotePayload,
} from '../types/api';
import {asBool} from './format';

type BoolLike = boolean | number | null | undefined;

export type RawDish = Omit<Dish, 'shelf' | 'sellable'> & {
  shelf: BoolLike;
  sellable: BoolLike;
};

export type RawCartItem = Omit<CartItem, 'shelf'> & {
  shelf: BoolLike;
};

export type RawOrderSummary = Omit<OrderSummary, 'pending_cancel'> & {
  pending_cancel: BoolLike;
};

export type RawOrderDetail = Omit<OrderDetail, 'pending_cancel'> & {
  pending_cancel: BoolLike;
};

export type RawAdminUser = Omit<AdminUser, 'enabled'> & {
  enabled: BoolLike;
};

export function normalizeDish(raw: RawDish): Dish {
  return {
    ...raw,
    shelf: asBool(raw.shelf),
    sellable: asBool(raw.sellable),
  };
}

export function normalizeCartItem(raw: RawCartItem): CartItem {
  return {
    ...raw,
    shelf: asBool(raw.shelf),
  };
}

export function normalizeOrderSummary(raw: RawOrderSummary): OrderSummary {
  return {
    ...raw,
    pending_cancel: asBool(raw.pending_cancel),
  };
}

export function normalizeOrderDetail(raw: RawOrderDetail): OrderDetail {
  return {
    ...raw,
    pending_cancel: asBool(raw.pending_cancel),
  };
}

export function normalizeAdminUser(raw: RawAdminUser): AdminUser {
  return {
    ...raw,
    enabled: asBool(raw.enabled),
  };
}

export function isRequotePayload(value: unknown): value is RequotePayload {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  if (obj.code !== 'REQUOTE') return false;
  if (
    typeof obj.oldTotal !== 'number' ||
    typeof obj.total !== 'number' ||
    typeof obj.fee !== 'number'
  ) {
    return false;
  }
  if (!Array.isArray(obj.items)) return false;
  return obj.items.every((item) => {
    if (!item || typeof item !== 'object') return false;
    const it = item as Record<string, unknown>;
    return (
      typeof it.id === 'number' &&
      typeof it.name === 'string' &&
      typeof it.quantity === 'number' &&
      typeof it.price === 'number'
    );
  });
}
