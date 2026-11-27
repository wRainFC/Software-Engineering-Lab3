import {ArrowRight, Bike, CheckCircle2, Eye, EyeOff, ShieldCheck, Store, UtensilsCrossed} from 'lucide-react';
import {useState, type FormEvent} from 'react';
import {useAuth} from '../context/AuthContext';
import {useToast} from '../context/ToastContext';

const FLOW_ITEMS = [
  {icon: UtensilsCrossed, role: '顾客点餐', desc: '单店购物袋、报价核验与断线幂等恢复'},
  {icon: Store, role: '商家履约', desc: '菜品库存维护、5 分钟接单倒计时与看板流转'},
  {icon: Bike, role: '骑手配送', desc: '取餐、送达与配送异常上报全链路留痕'},
  {icon: ShieldCheck, role: '平台监管', desc: '调度改派、退款重试、资金汇总与操作审计'},
];

export function AuthPage() {
  const {login, registerAndLogin} = useAuth();
  const {notify} = useToast();
  const [registerMode, setRegisterMode] = useState(false);
  const [account, setAccount] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!account.trim()) {
      setError('请输入账号');
      return;
    }
    if (registerMode && password.length < 8) {
      setError('注册密码至少需要 8 位字符');
      return;
    }
    if (!password) {
      setError('请输入密码');
      return;
    }
    setSubmitting(true);
    try {
      if (registerMode) {
        await registerAndLogin(account.trim(), password);
        notify('注册成功，已自动登录', 'success');
      } else {
        await login(account.trim(), password);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败，请稍后重试');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-[980px] grid grid-cols-1 lg:grid-cols-12 rounded-[24px] overflow-hidden border border-stone-line shadow-lift bg-white">
        {/* Left Editorial Brand Story Panel */}
        <section className="lg:col-span-6 bg-parchment relative p-8 sm:p-10 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-stone-line">
          <div>
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-brand text-white flex items-center justify-center font-serif text-xl font-bold shadow-sm">
                速
              </div>
              <div>
                <div className="font-serif text-xl font-bold tracking-tight text-ink">速达外卖</div>
                <div className="text-xs text-ink-muted">Suda Food Delivery &amp; Fulfillment</div>
              </div>
            </div>

            <h1 className="mt-8 font-serif text-2xl sm:text-3xl font-bold text-ink leading-snug tracking-tight">
              一笔订单，四方接力，
              <br />
              每一步状态清晰可溯。
            </h1>
            <p className="mt-3 text-sm text-ink-secondary leading-relaxed">
              覆盖选店点餐、库存扣减、商家接单备餐、平台调度改派、骑手配送及模拟资金退款的完整业务闭环。
            </p>

            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {FLOW_ITEMS.map(({icon: Icon, role, desc}) => (
                <div
                  key={role}
                  className="rounded-2xl bg-ivory/90 border border-stone-line p-3.5 flex flex-col gap-1.5"
                >
                  <div className="flex items-center gap-2 text-ink font-medium text-sm">
                    <span className="w-7 h-7 rounded-lg bg-brand-soft text-brand flex items-center justify-center">
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    {role}
                  </div>
                  <p className="text-xs text-ink-secondary leading-relaxed">{desc}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-8 pt-4 border-t border-stone-line flex items-center gap-2 text-xs text-ink-muted">
            <CheckCircle2 className="w-3.5 h-3.5 text-sage shrink-0" />
            <span>教学演示系统 · 模拟支付与全额退款流程</span>
          </div>
        </section>

        {/* Right Form Panel */}
        <section className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-center bg-white">
          <div className="max-w-sm w-full mx-auto">
            <p className="text-xs font-semibold uppercase tracking-widest text-brand">
              {registerMode ? 'Create Customer Account' : 'Sign In'}
            </p>
            <h2 className="mt-1.5 text-2xl font-semibold text-ink tracking-tight">
              {registerMode ? '注册顾客账号' : '欢迎回来'}
            </h2>
            <p className="mt-1.5 text-sm text-ink-secondary">
              {registerMode
                ? '创建新顾客账号后将自动进入点餐页。'
                : '请输入账号和密码以进入对应角色的工作台。'}
            </p>

            <form onSubmit={handleSubmit} className="mt-7 space-y-4" noValidate>
              <div>
                <label htmlFor="auth-account" className="block text-xs font-medium text-ink-secondary mb-1.5">
                  账号
                </label>
                <input
                  id="auth-account"
                  type="text"
                  autoComplete="username"
                  autoFocus
                  className="editorial-input"
                  placeholder="请输入账号名"
                  value={account}
                  onChange={(e) => setAccount(e.target.value)}
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-xs font-medium text-ink-secondary mb-1.5">
                  密码
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPwd ? 'text' : 'password'}
                    autoComplete={registerMode ? 'new-password' : 'current-password'}
                    className="editorial-input pr-10"
                    placeholder={registerMode ? '至少 8 位字符' : '请输入密码'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-ink-muted hover:text-ink"
                    aria-label={showPwd ? '隐藏密码' : '显示密码'}
                  >
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {registerMode && (
                  <p className="mt-1.5 text-xs text-ink-muted">密码长度需为 8 至 72 字节。</p>
                )}
              </div>

              {error && (
                <div className="rounded-xl bg-crimson-soft border border-crimson-border px-3.5 py-2.5 text-xs text-crimson">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="btn-primary btn-lg w-full mt-2"
              >
                <span>{submitting ? '正在提交…' : registerMode ? '注册并登录' : '登录'}</span>
                {!submitting && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-stone-subtle text-center">
              <button
                type="button"
                onClick={() => {
                  setRegisterMode((m) => !m);
                  setError('');
                }}
                className="text-sm text-ink-secondary hover:text-brand font-medium transition-colors"
              >
                {registerMode ? '已有账号？返回登录' : '还没有账号？注册顾客账号'}
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
