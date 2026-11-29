import {useEffect, useState, type FormEvent} from 'react';
import {Modal} from '../../context/DialogContext';
import {useToast} from '../../context/ToastContext';
import {api} from '../../lib/api';
import type {Address} from '../../types/api';

export function AddressModal({
  editingAddr,
  onClose,
  onSaved,
}: {
  editingAddr: Partial<Address> | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const {notify} = useToast();
  const [form, setForm] = useState({contact: '', phone: '', region: '', detail: ''});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editingAddr) return;
    setForm({
      contact: editingAddr.contact ?? '',
      phone: editingAddr.phone ?? '',
      region: editingAddr.region ?? '',
      detail: editingAddr.detail ?? '',
    });
  }, [editingAddr]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const contact = form.contact.trim();
    const phone = form.phone.trim();
    const region = form.region.trim();
    const detail = form.detail.trim();
    if (!contact || !phone || !region || !detail) {
      notify('请完整填写联系人、手机号、服务区域与详细地址', 'warning');
      return;
    }
    setSaving(true);
    try {
      const path = editingAddr?.id ? '/addresses/' + editingAddr.id : '/addresses';
      await api(path, 'POST', {contact, phone, region, detail});
      onClose();
      notify(editingAddr?.id ? '收货地址已更新' : '收货地址已新增', 'success');
      await onSaved();
    } catch (err) {
      notify(err instanceof Error ? err.message : '保存地址失败', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={editingAddr !== null}
      title={editingAddr?.id ? '编辑收货地址' : '新增收货地址'}
      onClose={onClose}
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1.5">联系人</label>
            <input
              type="text"
              required
              maxLength={80}
              className="editorial-input"
              placeholder="如：王同学"
              value={form.contact}
              onChange={(e) => setForm((f) => ({...f, contact: e.target.value}))}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1.5">手机号</label>
            <input
              type="tel"
              required
              className="editorial-input tabular"
              placeholder="13800000001"
              value={form.phone}
              onChange={(e) => setForm((f) => ({...f, phone: e.target.value}))}
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-ink-secondary mb-1.5">服务区域</label>
          <input
            type="text"
            required
            maxLength={100}
            className="editorial-input"
            placeholder="如：仙林校区（需与店铺服务区匹配）"
            value={form.region}
            onChange={(e) => setForm((f) => ({...f, region: e.target.value}))}
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-ink-secondary mb-1.5">详细地址</label>
          <input
            type="text"
            required
            maxLength={240}
            className="editorial-input"
            placeholder="楼栋、门牌号等"
            value={form.detail}
            onChange={(e) => setForm((f) => ({...f, detail: e.target.value}))}
          />
        </div>
        <div className="flex justify-end gap-2.5 pt-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            取消
          </button>
          <button type="submit" disabled={saving} className="btn-primary">
            {saving ? '保存中…' : '保存地址'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
