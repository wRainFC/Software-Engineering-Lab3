import type {CheckoutCommand} from '../types/api';

export function safeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function safeJsonParse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function checkoutStorageKey(actorId: number): string {
  return `delivery.checkout.${actorId}`;
}

export function readPendingCheckout(actorId: number): CheckoutCommand | null {
  const key = checkoutStorageKey(actorId);
  const parsed = safeJsonParse<CheckoutCommand>(localStorage.getItem(key));
  if (!parsed || typeof parsed.requestNo !== 'string' || !Array.isArray(parsed.items)) {
    if (localStorage.getItem(key)) {
      localStorage.removeItem(key);
    }
    return null;
  }
  return parsed;
}

export function savePendingCheckout(actorId: number, cmd: CheckoutCommand): void {
  localStorage.setItem(checkoutStorageKey(actorId), JSON.stringify(cmd));
}

export function clearPendingCheckout(actorId: number): void {
  localStorage.removeItem(checkoutStorageKey(actorId));
}

export interface ActionPayload {
  action: string;
  version: number;
  reason: string;
  riderId: number | null;
  taskId: number | null;
}

export function getOrCreateActionRequestNo(
  actorId: number,
  orderId: number,
  body: ActionPayload,
): {key: string; requestNo: string} {
  const key = `delivery.action.${actorId}.${orderId}.${body.action}`;
  const signature = JSON.stringify(body);
  const saved = safeJsonParse<{signature: string; requestNo: string}>(sessionStorage.getItem(key));
  const requestNo = saved?.signature === signature ? saved.requestNo : safeUuid();
  sessionStorage.setItem(key, JSON.stringify({signature, requestNo}));
  return {key, requestNo};
}

export function clearActionRequestNo(key: string): void {
  sessionStorage.removeItem(key);
}
