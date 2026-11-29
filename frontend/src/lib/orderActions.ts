import type {OrderAction} from '../types/api';
import {api} from './api';
import {labelOf} from './format';
import {clearActionRequestNo, getOrCreateActionRequestNo, type ActionPayload} from './idempotency';

export interface ActionDialogHandlers {
  confirm: (opts: {
    title: string;
    description?: string;
    confirmLabel?: string;
    danger?: boolean;
  }) => Promise<boolean>;
  prompt: (opts: {
    title: string;
    description?: string;
    label: string;
    placeholder?: string;
    confirmLabel?: string;
    danger?: boolean;
  }) => Promise<string | null>;
}

const REASON_ACTIONS: ReadonlySet<OrderAction> = new Set([
  'REQUEST_CANCEL',
  'DECLINE',
  'REJECT',
  'ABORT',
  'EXCEPTION',
]);
const CANCEL_CONFIRM_ACTIONS: ReadonlySet<OrderAction> = new Set(['CANCEL', 'APPROVE']);

export async function executeOrderAction({
  actorId,
  orderId,
  version,
  action,
  extra,
  dialogs,
}: {
  actorId: number;
  orderId: number;
  version: number;
  action: OrderAction;
  extra?: {riderId?: number | null; taskId?: number | null; reason?: string};
  dialogs: ActionDialogHandlers;
}): Promise<boolean> {
  let reason = extra?.reason ?? '';

  if (REASON_ACTIONS.has(action) && !reason) {
    const title = action === 'EXCEPTION' ? '上报配送异常' : labelOf(action);
    const input = await dialogs.prompt({
      title,
      description: '该说明将记入订单履约时间线与操作审计日志。',
      label: '原因或详细说明',
      confirmLabel: '确认提交',
      danger: action !== 'REQUEST_CANCEL',
    });
    if (input === null) return false;
    reason = input;
  }

  if (CANCEL_CONFIRM_ACTIONS.has(action)) {
    const ok = await dialogs.confirm({
      title: action === 'APPROVE' ? '同意取消订单' : '确认直接取消订单',
      description: '取消后将按规则回补库存（若未开始制作）并自动创建全额模拟退款。',
      confirmLabel: '确认取消并退款',
      danger: true,
    });
    if (!ok) return false;
  }

  const body: ActionPayload = {
    action,
    version,
    reason,
    riderId: extra?.riderId ?? null,
    taskId: extra?.taskId ?? null,
  };
  const {key, requestNo} = getOrCreateActionRequestNo(actorId, orderId, body);
  await api('/orders/' + orderId + '/actions', 'POST', {...body, requestNo});
  clearActionRequestNo(key);
  return true;
}
