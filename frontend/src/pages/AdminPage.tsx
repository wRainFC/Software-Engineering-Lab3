import {Search, ShieldOff, Store, UserPlus, Users} from 'lucide-react';
import {useCallback, useEffect, useMemo, useState, type FormEvent} from 'react';
import {PageSkeleton} from '../components/EmptyState';
import {StatusBadge} from '../components/StatusBadge';
import {useAuth} from '../context/AuthContext';
import {Modal, useDialog} from '../context/DialogContext';
import {useToast} from '../context/ToastContext';
import {api} from '../lib/api';
import {asBool, formatMoney, ROLE_META} from '../lib/format';
import type {AdminUser, Role, Shop} from '../types/api';

export function AdminPage({
  refreshSignal,
  onBusyChange,
}: {
  refreshSignal: number;
  onBusyChange?: (busy: boolean) => void;
}) {
  const {actor} = useAuth();
  const {notify} = useToast();
  const {prompt, confirm} = useDialog();

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [shops, setShops] = useState<Shop[]>([]);
  const [roleFilter, setRoleFilter] = useState<string>('');
  const [search, setSearch] = useState('');
  const [initialLoading, setInitialLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Provision user modal
  const [provisionOpen, setProvisionOpen] = useState(false);
  const [newUser, setNewUser] = useState({account: '', password: '', role: 'MERCHANT'});
  const [provisioning, setProvisioning] = useState(false);

  const loadData = useCallback(async () => {
    const [u, s] = await Promise.all([api<AdminUser[]>('/admin/users'), api<Shop[]>('/shops')]);
    setUsers(u);
    setShops(s);
  }, []);

  useEffect(() => {
    let active = true;
    onBusyChange?.(true);
    loadData()
      .catch((e) => {
        if (active) notify(e instanceof Error ? e.message : '加载管理数据失败', 'error');
      })
      .finally(() => {
        if (active) {
          setInitialLoading(false);
          onBusyChange?.(false);
        }
      });
    return () => {
      active = false;
    };
  }, [loadData, refreshSignal, notify, onBusyChange]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter && u.role !== roleFilter) return false;
      if (q && !u.account.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [users, roleFilter, search]);

  const handleProvision = async (e: FormEvent) => {
    e.preventDefault();
    if (newUser.password.length < 8) {
      notify('初始密码至少 8 位', 'warning');
      return;
    }
    setProvisioning(true);
    try {
      await api('/admin/users', 'POST', {
        account: newUser.account.trim(),
        password: newUser.password,
        role: newUser.role,
      });
      setProvisionOpen(false);
      setNewUser({account: '', password: '', role: 'MERCHANT'});
      notify('账号开通成功', 'success');
      await loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : '开通账号失败', 'error');
    } finally {
      setProvisioning(false);
    }
  };

  const toggleUserAccess = async (u: AdminUser) => {
    const enabled = asBool(u.enabled);
    let reason = '';
    if (enabled) {
      const input = await prompt({
        title: `停用账号「${u.account}」`,
        description: '停用后该账号将立即失效，不可继续发起任何请求。',
        label: '停用原因',
        confirmLabel: '确认停用',
        danger: true,
      });
      if (input === null) return;
      reason = input;
    } else {
      const ok = await confirm({
        title: `重新启用账号「${u.account}」`,
        description: '启用后该账号可重新登录系统。',
        confirmLabel: '确认启用',
      });
      if (!ok) return;
    }
    setBusyKey(`user-${u.id}`);
    try {
      await api(`/admin/users/${u.id}/access`, 'POST', {enabled: !enabled, reason});
      notify(enabled ? '已停用账号' : '已启用账号', 'success');
      await loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : '操作失败', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const closeShop = async (s: Shop) => {
    const reason = await prompt({
      title: `强制关闭店铺「${s.name}」`,
      description: '强制关店后，该店铺不可再被顾客下单，且商家不可自行重新开启。',
      label: '关店原因',
      confirmLabel: '确认强制关店',
      danger: true,
    });
    if (reason === null) return;
    setBusyKey(`shop-${s.id}`);
    try {
      await api(`/shops/${s.id}/close`, 'POST', {reason});
      notify('店铺已强制关闭', 'warning');
      await loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : '关店失败', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  if (initialLoading) return <PageSkeleton cards={2} />;

  return (
    <div className="space-y-6">
      {/* User Accounts Governance */}
      <section className="editorial-card overflow-hidden">
        <div className="p-5 border-b border-stone-subtle flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-brand-soft text-brand flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-ink">账号管理 ({users.length})</h2>
              <p className="text-xs text-ink-muted">开通商家/配送员账号或变更账号启停权限</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setProvisionOpen(true)}
            className="btn-primary btn-sm"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>开通账号</span>
          </button>
        </div>

        <div className="px-5 py-3 bg-canvas border-b border-stone-subtle flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              className="editorial-input h-8 text-xs pl-8"
              placeholder="筛选账号名…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['', 'CUSTOMER', 'MERCHANT', 'RIDER', 'ADMIN'] as const).map((r) => (
              <button
                key={r || 'ALL'}
                type="button"
                onClick={() => setRoleFilter(r)}
                className={`rounded-full px-3 py-1 text-xs font-medium border transition-colors ${
                  roleFilter === r
                    ? 'bg-ink text-white border-ink'
                    : 'bg-white text-ink-secondary border-stone-line hover:border-stone-hover'
                }`}
              >
                {r ? ROLE_META[r as Role].short : '全部角色'}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-canvas/70 text-xs text-ink-muted">
              <tr>
                <th className="text-left font-medium px-5 py-3">ID</th>
                <th className="text-left font-medium px-4 py-3">账号</th>
                <th className="text-left font-medium px-4 py-3">角色</th>
                <th className="text-left font-medium px-4 py-3">状态</th>
                <th className="text-right font-medium px-5 py-3">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-subtle">
              {filteredUsers.map((u) => {
                const enabled = asBool(u.enabled);
                const isSelf = u.id === actor?.id;
                const meta = ROLE_META[u.role];
                return (
                  <tr key={u.id} className="hover:bg-canvas/60 transition-colors">
                    <td className="px-5 py-3 text-xs font-mono text-ink-muted">#{u.id}</td>
                    <td className="px-4 py-3 font-medium text-ink">{u.account}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
                      >
                        {meta.short}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        code={enabled ? 'OPEN' : 'CLOSED'}
                        text={enabled ? '启用' : '已停用'}
                      />
                    </td>
                    <td className="px-5 py-3 text-right">
                      {isSelf ? (
                        <span className="text-xs text-ink-muted">当前账号</span>
                      ) : (
                        <button
                          type="button"
                          disabled={busyKey === `user-${u.id}`}
                          onClick={() => toggleUserAccess(u)}
                          className={enabled ? 'btn-danger btn-sm' : 'btn-secondary btn-sm'}
                        >
                          {enabled ? '停用' : '启用'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Shop Governance */}
      <section className="editorial-card overflow-hidden">
        <div className="p-5 border-b border-stone-subtle flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-amberwarm-soft text-amberwarm flex items-center justify-center">
            <Store className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-ink">店铺监管 ({shops.length})</h2>
            <p className="text-xs text-ink-muted">查看平台入驻门店状态，必要时执行强制关店</p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-canvas/70 text-xs text-ink-muted">
              <tr>
                <th className="text-left font-medium px-5 py-3">店铺名称</th>
                <th className="text-left font-medium px-4 py-3">服务区域</th>
                <th className="text-right font-medium px-4 py-3">配送费</th>
                <th className="text-left font-medium px-4 py-3">状态</th>
                <th className="text-left font-medium px-4 py-3">监管说明</th>
                <th className="text-right font-medium px-5 py-3">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-subtle">
              {shops.map((s) => (
                <tr key={s.id} className="hover:bg-canvas/60 transition-colors">
                  <td className="px-5 py-3 font-medium text-ink">{s.name}</td>
                  <td className="px-4 py-3 text-xs text-ink-secondary">{s.areas}</td>
                  <td className="px-4 py-3 text-right tabular text-ink-secondary">
                    {formatMoney(s.fee)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge code={s.status} />
                  </td>
                  <td className="px-4 py-3 text-xs text-ink-secondary max-w-xs break-words">
                    {s.reason || '—'}
                  </td>
                  <td className="px-5 py-3 text-right">
                    {s.status === 'CLOSED' ? (
                      <span className="text-xs text-ink-muted">已关闭</span>
                    ) : (
                      <button
                        type="button"
                        disabled={busyKey === `shop-${s.id}`}
                        onClick={() => closeShop(s)}
                        className="btn-danger btn-sm"
                      >
                        <ShieldOff className="w-3.5 h-3.5" />
                        <span>强制关店</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Provision Account Modal */}
      <Modal
        open={provisionOpen}
        title="开通商家或配送员账号"
        onClose={() => setProvisionOpen(false)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleProvision} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1.5">账号名</label>
            <input
              type="text"
              required
              maxLength={64}
              className="editorial-input"
              placeholder="如：merchant2 或 rider3"
              value={newUser.account}
              onChange={(e) => setNewUser((u) => ({...u, account: e.target.value}))}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1.5">
              初始密码（至少 8 位）
            </label>
            <input
              type="password"
              required
              minLength={8}
              className="editorial-input"
              value={newUser.password}
              onChange={(e) => setNewUser((u) => ({...u, password: e.target.value}))}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1.5">角色</label>
            <select
              className="editorial-input"
              value={newUser.role}
              onChange={(e) => setNewUser((u) => ({...u, role: e.target.value}))}
            >
              <option value="MERCHANT">商家</option>
              <option value="RIDER">配送员</option>
            </select>
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setProvisionOpen(false)}
            >
              取消
            </button>
            <button type="submit" disabled={provisioning} className="btn-primary">
              {provisioning ? '开通中…' : '确认开通'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
