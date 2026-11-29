import {ArrowRight} from 'lucide-react';
import {Modal} from '../../context/DialogContext';
import {formatMoney} from '../../lib/format';
import {safeUuid} from '../../lib/idempotency';
import type {CheckoutCommand, RequotePayload} from '../../types/api';

export function RequoteModal({
  requote,
  submitting,
  onClose,
  onConfirm,
}: {
  requote: {cmd: CheckoutCommand; quote: RequotePayload} | null;
  submitting: boolean;
  onClose: () => void;
  onConfirm: (nextCmd: CheckoutCommand) => void;
}) {
  return (
    <Modal
      open={requote !== null}
      title="报价已变更，请确认新金额"
      subtitle="菜品单价或配送费在您结算期间发生变化，确认后将使用新请求号重新下单。"
      onClose={onClose}
      maxWidth="max-w-md"
    >
      {requote && (
        <div className="space-y-4">
          <div className="rounded-xl bg-amberwarm-soft border border-amberwarm-border p-3.5 flex items-center justify-between text-sm">
            <span className="text-ink-secondary">总计变化</span>
            <div className="flex items-center gap-2 tabular font-semibold">
              <span className="text-ink-muted line-through">
                {formatMoney(requote.quote.oldTotal)}
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-amberwarm" />
              <span className="text-brand-deep text-base">{formatMoney(requote.quote.total)}</span>
            </div>
          </div>

          <div className="rounded-xl border border-stone-line divide-y divide-stone-subtle text-sm">
            {requote.quote.items.map((item) => (
              <div key={item.id} className="px-3.5 py-2.5 flex justify-between gap-2">
                <span className="text-ink">
                  {item.name} <span className="text-ink-muted">× {item.quantity}</span>
                </span>
                <span className="tabular font-medium text-ink">
                  {formatMoney(item.price)} / 份
                </span>
              </div>
            ))}
            <div className="px-3.5 py-2.5 flex justify-between text-xs text-ink-secondary bg-canvas">
              <span>最新配送费</span>
              <span className="tabular font-medium text-ink">
                {formatMoney(requote.quote.fee)}
              </span>
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" className="btn-secondary" onClick={onClose}>
              取消
            </button>
            <button
              type="button"
              disabled={submitting}
              className="btn-primary"
              onClick={() => {
                const nextCmd: CheckoutCommand = {
                  ...requote.cmd,
                  requestNo: safeUuid(),
                  confirmedTotal: requote.quote.total,
                  confirmedFee: requote.quote.fee,
                  items: requote.quote.items.map((i) => ({
                    dishId: i.id,
                    quantity: i.quantity,
                    price: i.price,
                  })),
                };
                onConfirm(nextCmd);
              }}
            >
              确认新报价并下单
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
