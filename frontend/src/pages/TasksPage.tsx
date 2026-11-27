import {
  AlertTriangle,
  Bike,
  CheckCircle2,
  Copy,
  MapPin,
  PackageCheck,
  Phone,
  Store,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useState} from 'react';
import {EmptyState, PageSkeleton} from '../components/EmptyState';
import {StatusBadge} from '../components/StatusBadge';
import {useAuth} from '../context/AuthContext';
import {useDialog} from '../context/DialogContext';
import {useToast} from '../context/ToastContext';
import {api} from '../lib/api';
import {formatDateTime} from '../lib/format';
import {executeOrderAction} from '../lib/orderActions';
import type {RiderTask} from '../types/api';

export function TasksPage({
  refreshSignal,
  onBusyChange,
}: {
  refreshSignal: number;
  onBusyChange?: (busy: boolean) => void;
}) {
  const {actor} = useAuth();
  const {notify} = useToast();
  const dialogs = useDialog();

  const [tasks, setTasks] = useState<RiderTask[]>([]);
  const [tab, setTab] = useState<'active' | 'history'>('active');
  const [initialLoading, setInitialLoading] = useState(true);
  const [busyTaskId, setBusyTaskId] = useState<number | null>(null);

  const loadTasks = useCallback(async () => {
    const rows = await api<RiderTask[]>('/tasks');
    setTasks(rows);
  }, []);

  useEffect(() => {
    let active = true;
    onBusyChange?.(true);
    loadTasks()
      .catch((e) => {
        if (active) notify(e instanceof Error ? e.message : '加载配送任务失败', 'error');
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
  }, [loadTasks, refreshSignal, notify, onBusyChange]);

  const activeTasks = useMemo(
    () => tasks.filter((t) => t.status === 'ASSIGNED' || t.status === 'PICKED'),
    [tasks],
  );
  const historyTasks = useMemo(
    () => tasks.filter((t) => t.status !== 'ASSIGNED' && t.status !== 'PICKED'),
    [tasks],
  );

  const handleAction = async (task: RiderTask, action: 'PICK' | 'DELIVER' | 'EXCEPTION') => {
    if (!actor || busyTaskId !== null) return;
    setBusyTaskId(task.id);
    try {
      const done = await executeOrderAction({
        actorId: actor.id,
        orderId: task.order_id,
        version: task.version,
        action,
        extra: {taskId: task.id},
        dialogs,
      });
      if (done) {
        notify(
          action === 'PICK'
            ? '已确认取餐，开始配送'
            : action === 'DELIVER'
              ? '已确认送达'
              : '已上报配送异常',
          action === 'EXCEPTION' ? 'warning' : 'success',
        );
        await loadTasks();
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : '操作失败', 'error');
      await loadTasks();
    } finally {
      setBusyTaskId(null);
    }
  };

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify(`已复制${label}`, 'success');
    } catch {
      notify('当前环境不支持自动复制', 'warning');
    }
  };

  if (initialLoading) return <PageSkeleton cards={2} />;

  const list = tab === 'active' ? activeTasks : historyTasks;

  return (
    <div className="space-y-5">
      {/* Segmented Tabs */}
      <div className="inline-flex rounded-2xl bg-parchment border border-stone-line p-1 gap-1">
        <button
          type="button"
          onClick={() => setTab('active')}
          className={`rounded-xl px-4 py-2 text-sm font-medium transition-all flex items-center gap-2 ${
            tab === 'active'
              ? 'bg-white text-ink shadow-card'
              : 'text-ink-secondary hover:text-ink'
          }`}
        >
          <span>当前配送任务</span>
          <span className="rounded-full bg-brand-soft text-brand-deep px-2 py-0.5 text-xs font-semibold tabular">
            {activeTasks.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setTab('history')}
          className={`rounded-xl px-4 py-2 text-sm font-medium transition-all flex items-center gap-2 ${
            tab === 'history'
              ? 'bg-white text-ink shadow-card'
              : 'text-ink-secondary hover:text-ink'
          }`}
        >
          <span>历史任务</span>
          <span className="rounded-full bg-canvas border border-stone-line text-ink-secondary px-2 py-0.5 text-xs font-semibold tabular">
            {historyTasks.length}
          </span>
        </button>
      </div>

      {list.length === 0 ? (
        <EmptyState
          icon={<Bike className="w-5 h-5" />}
          title={tab === 'active' ? '当前没有进行中的配送任务' : '暂无历史配送记录'}
          description={
            tab === 'active'
              ? '管理员指派新订单后，任务会自动出现在这里。'
              : '完成送达、上报异常或被改派撤销的任务会归档至此。'
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {list.map((t) => {
            const busy = busyTaskId === t.id;
            return (
              <article key={t.id} className="editorial-card p-5 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <Store className="w-4 h-4 text-brand shrink-0" />
                        <h3 className="text-base font-semibold text-ink">{t.shop_name}</h3>
                      </div>
                      <p className="text-xs font-mono text-ink-muted mt-0.5 break-all">
                        {t.order_no}
                      </p>
                    </div>
                    <StatusBadge code={t.status} />
                  </div>

                  {tab === 'active' && (
                    <div className="rounded-xl bg-canvas border border-stone-subtle p-3.5 space-y-2.5 text-sm">
                      {t.shop_phone && (
                        <div className="flex items-center justify-between gap-2 text-xs text-ink-secondary">
                          <span className="flex items-center gap-1.5">
                            <Phone className="w-3.5 h-3.5 text-ink-muted" />
                            <span>商家电话：</span>
                            <strong className="text-ink tabular">{t.shop_phone}</strong>
                          </span>
                          <button
                            type="button"
                            onClick={() => copyText(t.shop_phone!, '商家电话')}
                            className="text-ink-muted hover:text-brand p-1"
                            aria-label="复制商家电话"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                      {t.contact && (
                        <div className="flex items-center justify-between gap-2 text-xs text-ink-secondary">
                          <span className="flex items-center gap-1.5">
                            <Phone className="w-3.5 h-3.5 text-brand" />
                            <span>收件人：</span>
                            <strong className="text-ink">
                              {t.contact} <span className="tabular">{t.phone}</span>
                            </strong>
                          </span>
                          {t.phone && (
                            <button
                              type="button"
                              onClick={() => copyText(t.phone!, '收件人电话')}
                              className="text-ink-muted hover:text-brand p-1"
                              aria-label="复制收件人电话"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                      {t.address && (
                        <div className="flex items-start justify-between gap-2 text-xs text-ink-secondary pt-1 border-t border-stone-subtle">
                          <span className="flex items-start gap-1.5 leading-relaxed">
                            <MapPin className="w-3.5 h-3.5 text-brand shrink-0 mt-0.5" />
                            <span className="text-ink font-medium">{t.address}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => copyText(t.address!, '收货地址')}
                            className="text-ink-muted hover:text-brand p-1 shrink-0"
                            aria-label="复制收货地址"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted tabular">
                    <span>指派：{formatDateTime(t.assigned_at)}</span>
                    {t.picked_at && <span>取餐：{formatDateTime(t.picked_at)}</span>}
                    {t.ended_at && <span>结束：{formatDateTime(t.ended_at)}</span>}
                  </div>

                  {t.reason && (
                    <div className="rounded-xl bg-crimson-soft border border-crimson-border px-3 py-2 text-xs text-crimson">
                      备注：{t.reason}
                    </div>
                  )}
                </div>

                {tab === 'active' && (
                  <div className="pt-3 border-t border-stone-subtle flex flex-wrap gap-2.5">
                    {t.status === 'ASSIGNED' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleAction(t, 'PICK')}
                        className="btn-primary flex-1"
                      >
                        <PackageCheck className="w-4 h-4" />
                        <span>确认取餐</span>
                      </button>
                    )}
                    {t.status === 'PICKED' && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleAction(t, 'DELIVER')}
                          className="btn-primary flex-1"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>确认送达</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleAction(t, 'EXCEPTION')}
                          className="btn-danger"
                        >
                          <AlertTriangle className="w-4 h-4" />
                          <span>上报异常</span>
                        </button>
                      </>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
