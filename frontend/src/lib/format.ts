import type {OrderStatus, Role} from '../types/api';

export const ORDER_STATES: OrderStatus[] = [
  'WAITING',
  'ACCEPTED',
  'COOKING',
  'READY',
  'DELIVERING',
  'EXCEPTION',
  'DELIVERED',
  'COMPLETED',
  'CANCELLED',
];

export const LABELS: Record<string, string> = {
  CUSTOMER: '顾客',
  MERCHANT: '商家',
  ADMIN: '平台管理员',
  RIDER: '配送员',
  SYSTEM: '系统',
  GUEST: '访客',
  OPEN: '营业中',
  PAUSED: '已停业',
  CLOSED: '平台关闭',
  WAITING: '待接单',
  ACCEPTED: '已接单',
  COOKING: '制作中',
  READY: '待配送',
  DELIVERING: '配送中',
  EXCEPTION: '配送异常',
  DELIVERED: '已送达',
  COMPLETED: '已完成',
  CANCELLED: '已取消',
  PENDING: '待处理',
  PROCESSING: '退款中',
  FAILED: '失败',
  REFUNDED: '已退款',
  APPROVED: '已同意',
  DECLINED: '已驳回',
  EXPIRED: '已失效',
  ASSIGNED: '待取餐',
  PICKED: '配送中',
  REVOKED: '已撤销',
  DENIED: '拒绝',
  OK: '成功',
  ACCEPT: '接单',
  REJECT: '拒单',
  CANCEL: '直接取消',
  TIMEOUT: '超时取消',
  REQUEST_CANCEL: '申请取消',
  APPROVE: '同意取消',
  DECLINE: '驳回申请',
  COOK: '开始制作',
  CONFIRM: '确认收货',
  ASSIGN: '分配 / 改派',
  PICK: '确认取餐',
  DELIVER: '确认送达',
  RESTORE: '恢复待配送',
  ABORT: '终止履约并退款',
  RETRY_REFUND: '重试退款',
  PLACE: '提交订单',
  REFUND: '模拟退款',
  SAVE_SHOP: '保存店铺',
  SAVE_DISH: '保存菜品',
  CLOSE: '强制关店',
  CREATE_ACCOUNT: '开通账号',
  ACCOUNT_ACCESS: '变更账号权限',
};

export function labelOf(code: string | null | undefined): string {
  if (!code) return '—';
  return LABELS[code] ?? code;
}

export function refundLabel(code: string | null | undefined): string {
  if (code === 'PENDING') return '待退款';
  if (code === 'FAILED') return '退款失败';
  return labelOf(code);
}

export type Tone = 'ok' | 'warn' | 'info' | 'err' | 'neutral';

export function statusTone(code: string | null | undefined): Tone {
  switch (code) {
    case 'OPEN':
    case 'COMPLETED':
    case 'DELIVERED':
    case 'REFUNDED':
    case 'APPROVED':
    case 'OK':
      return 'ok';
    case 'WAITING':
    case 'ACCEPTED':
    case 'COOKING':
    case 'PENDING':
    case 'PROCESSING':
    case 'PAUSED':
      return 'warn';
    case 'READY':
    case 'DELIVERING':
    case 'ASSIGNED':
    case 'PICKED':
      return 'info';
    case 'EXCEPTION':
    case 'CANCELLED':
    case 'FAILED':
    case 'CLOSED':
    case 'DECLINED':
    case 'REVOKED':
    case 'DENIED':
      return 'err';
    default:
      return 'neutral';
  }
}

export const ROLE_META: Record<
  Role,
  {label: string; short: string; badgeClass: string; accentBar: string}
> = {
  CUSTOMER: {
    label: '顾客端',
    short: '顾客',
    badgeClass: 'bg-brand-soft text-brand-deep border-brand-border',
    accentBar: 'bg-brand',
  },
  MERCHANT: {
    label: '商家工作台',
    short: '商家',
    badgeClass: 'bg-amberwarm-soft text-amberwarm border-amberwarm-border',
    accentBar: 'bg-amberwarm',
  },
  RIDER: {
    label: '骑手配送台',
    short: '配送员',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
    accentBar: 'bg-teal-700',
  },
  ADMIN: {
    label: '平台监管台',
    short: '管理员',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    accentBar: 'bg-indigo-700',
  },
};

export function asBool(v: boolean | number | null | undefined): boolean {
  return v === true || v === 1;
}

export function formatMoney(cents: number | string | null | undefined): string {
  const n = Number(cents ?? 0);
  if (!Number.isFinite(n)) return '¥0.00';
  return '¥' + (n / 100).toFixed(2);
}

export function centsToYuanString(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return '';
  const n = Number(cents);
  if (!Number.isFinite(n)) return '';
  return (n / 100).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
}

/**
 * Parses a decimal yuan string (e.g., "22", "22.5", "22.50") into exact integer cents.
 * Avoids floating-point imprecision and complies with Jackson accept-float-as-int=false.
 */
export function parseYuanToCents(raw: string): number | null {
  const text = raw.trim();
  if (!text) return null;
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) return null;
  const whole = Number(match[1]);
  const frac = Number((match[2] ?? '').padEnd(2, '0'));
  const cents = whole * 100 + frac;
  return Number.isSafeInteger(cents) ? cents : null;
}

const dateFormatter = new Intl.DateTimeFormat('zh-CN', {
  dateStyle: 'short',
  timeStyle: 'medium',
  timeZone: 'Asia/Shanghai',
});

export function formatDateTime(ms: number | null | undefined): string {
  if (!ms) return '—';
  return dateFormatter.format(ms);
}

export function parseBeijingInputToMs(val: string): number | undefined {
  if (!val) return undefined;
  const parsed = Date.parse(val + ':00+08:00');
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function splitAreas(areas: string | null | undefined): string[] {
  if (!areas) return [];
  return areas
    .split(/[,，、]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function shopCoversRegion(areas: string | null | undefined, region: string | null | undefined): boolean {
  if (!region) return false;
  return splitAreas(areas).includes(region.trim());
}
