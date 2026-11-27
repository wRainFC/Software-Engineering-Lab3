import {ArrowRight, Eye, EyeOff, Lock, User} from 'lucide-react';
import {useState, type FormEvent} from 'react';
import {useAuth} from '../context/AuthContext';
import {useToast} from '../context/ToastContext';

const RELAY_STEPS = [
  {num: '01', label: '选店下单'},
  {num: '02', label: '接单备餐'},
  {num: '03', label: '调度配送'},
  {num: '04', label: '签收结算'},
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
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-canvas">
      {/* Left Editorial Hero Canvas */}
      <section className="lg:col-span-7 relative overflow-hidden bg-[#1D1714] text-[#FAF5EE] px-7 py-10 sm:px-12 sm:py-14 lg:px-16 lg:py-16 flex flex-col justify-between">
        {/* Warm ambient radial glows */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 -left-24 w-[460px] h-[460px] rounded-full opacity-35 blur-3xl"
          style={{
            background: 'radial-gradient(circle, #D4582F 0%, rgba(212,88,47,0) 70%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-36 right-[-80px] w-[420px] h-[420px] rounded-full opacity-25 blur-3xl"
          style={{
            background: 'radial-gradient(circle, #E39B4B 0%, rgba(227,155,75,0) 70%)',
          }}
        />

        {/* Brand Mark */}
        <header className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand text-white flex items-center justify-center font-serif text-xl font-bold shadow-md">
              速
            </div>
            <div>
              <div className="font-serif text-lg font-bold tracking-wide text-[#FFFDF9]">
                速达外卖
              </div>
              <div className="text-[10px] uppercase tracking-[0.22em] text-[#B8A99A]">
                SUDA DELIVERY
              </div>
            </div>
          </div>
          <span className="hidden sm:inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] text-[#D8CBC0]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#4ADE80]" />
            四端协同履约平台
          </span>
        </header>

        {/* Centerpiece Copy + Minimal Culinary Ticket Preview */}
        <div className="relative z-10 my-12 lg:my-0 max-w-xl">
          <div className="w-10 h-[2px] bg-brand mb-6" />
          <h1 className="font-serif text-4xl sm:text-5xl font-bold leading-[1.18] tracking-tight text-[#FFFDF9]">
            热食即达，
            <br />
            <span className="text-[#F1A37C]">履约有迹。</span>
          </h1>
          <p className="mt-5 text-sm sm:text-base text-[#C9BCB0] leading-relaxed max-w-md">
            从现做热餐下单、库存精确核验到骑手接力送达与资金审计，让每一笔订单在清晰秩序中流转。
          </p>

          {/* Architectural Order Status Card Preview */}
          <div className="mt-9 rounded-2xl border border-white/10 bg-white/[0.04] backdrop-blur-sm p-5 max-w-md">
            <div className="flex items-center justify-between text-xs text-[#B8A99A]">
              <span>实时履约视图</span>
              <span className="font-mono text-[11px] text-[#E8C5A8]">9-STATE FLOW</span>
            </div>
            <div className="mt-3.5 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-semibold text-[#FFFDF9]">老街牛肉面 · 红烧牛肉面</div>
                <div className="text-xs text-[#B8A99A] mt-0.5">仙林校区 · 5 分钟接单保障</div>
              </div>
              <div className="text-right tabular">
                <div className="text-base font-bold text-[#FFFDF9]">¥25.00</div>
                <div className="text-[11px] text-[#6EE7B7]">全额退款可溯</div>
              </div>
            </div>
            <div className="mt-4 pt-3.5 border-t border-white/10 flex items-center gap-2">
              <span className="h-1.5 flex-1 rounded-full bg-brand" />
              <span className="h-1.5 flex-1 rounded-full bg-brand" />
              <span className="h-1.5 flex-1 rounded-full bg-[#E39B4B]" />
              <span className="h-1.5 flex-1 rounded-full bg-white/15" />
            </div>
          </div>
        </div>

        {/* Bottom Minimal 4-Stage Rail */}
        <footer className="relative z-10 pt-6 border-t border-white/10">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {RELAY_STEPS.map((s) => (
              <div key={s.num} className="flex items-baseline gap-2">
                <span className="font-mono text-[11px] text-[#D4835D]">{s.num}</span>
                <span className="text-xs text-[#DFD5CB] tracking-wide">{s.label}</span>
              </div>
            ))}
          </div>
        </footer>
      </section>

      {/* Right Clean Auth Form Canvas */}
      <section className="lg:col-span-5 flex flex-col items-center justify-center p-6 sm:p-10 lg:p-12 bg-canvas">
        <div className="w-full max-w-[400px]">
          <div className="editorial-card p-7 sm:p-8 shadow-lift">
            {/* Segmented Mode Switcher */}
            <div className="grid grid-cols-2 rounded-xl bg-parchment p-1 border border-stone-subtle">
              <button
                type="button"
                onClick={() => {
                  setRegisterMode(false);
                  setError('');
                }}
                className={`h-9 rounded-lg text-sm font-medium transition-all ${
                  !registerMode
                    ? 'bg-white text-ink shadow-card'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                账号登录
              </button>
              <button
                type="button"
                onClick={() => {
                  setRegisterMode(true);
                  setError('');
                }}
                className={`h-9 rounded-lg text-sm font-medium transition-all ${
                  registerMode
                    ? 'bg-white text-ink shadow-card'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                顾客注册
              </button>
            </div>

            <div className="mt-6">
              <h2 className="text-xl font-semibold text-ink tracking-tight">
                {registerMode ? '创建顾客账号' : '欢迎回来'}
              </h2>
              <p className="mt-1 text-xs text-ink-secondary leading-relaxed">
                {registerMode
                  ? '注册完成后将自动登录并进入选店点餐页。'
                  : '输入账号与密码，系统将自动进入对应角色的工作台。'}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              <div>
                <label
                  htmlFor="auth-account"
                  className="block text-xs font-medium text-ink-secondary mb-1.5"
                >
                  账号
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-account"
                    type="text"
                    autoComplete="username"
                    autoFocus
                    className="editorial-input h-11 pl-10"
                    placeholder="请输入账号名"
                    value={account}
                    onChange={(e) => setAccount(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-medium text-ink-secondary mb-1.5"
                >
                  密码
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-password"
                    type={showPwd ? 'text' : 'password'}
                    autoComplete={registerMode ? 'new-password' : 'current-password'}
                    className="editorial-input h-11 pl-10 pr-10"
                    placeholder={registerMode ? '至少 8 位字符' : '请输入密码'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-ink-muted hover:text-ink transition-colors"
                    aria-label={showPwd ? '隐藏密码' : '显示密码'}
                  >
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {registerMode && (
                  <p className="mt-1.5 text-[11px] text-ink-muted">密码长度需在 8 至 72 字节之间。</p>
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
                className="btn-primary h-11 w-full text-sm mt-1"
              >
                <span>{submitting ? '正在提交…' : registerMode ? '注册并登录' : '登录工作台'}</span>
                {!submitting && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          </div>

          <p className="mt-5 text-center text-[11px] text-ink-muted">
            教学演示系统 · 模拟支付与全额退款流程
          </p>
        </div>
      </section>
    </div>
  );
}
