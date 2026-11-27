import {ArrowRight, Eye, EyeOff, Lock, User} from 'lucide-react';
import {useState, type FormEvent} from 'react';
import {useAuth} from '../context/AuthContext';
import {useToast} from '../context/ToastContext';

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
      {/* Left Focused Editorial Hero */}
      <section className="lg:col-span-7 relative overflow-hidden bg-[#1D1714] text-[#FAF5EE] px-8 py-12 sm:px-14 sm:py-16 lg:px-20 lg:py-20 flex flex-col justify-between">
        {/* Warm ambient radial glows */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 -left-24 w-[480px] h-[480px] rounded-full opacity-35 blur-3xl"
          style={{
            background: 'radial-gradient(circle, #D4582F 0%, rgba(212,88,47,0) 70%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-36 -right-24 w-[440px] h-[440px] rounded-full opacity-25 blur-3xl"
          style={{
            background: 'radial-gradient(circle, #E39B4B 0%, rgba(227,155,75,0) 70%)',
          }}
        />

        {/* Brand Header */}
        <header className="relative z-10 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-brand text-white flex items-center justify-center font-serif text-2xl font-bold shadow-md">
            速
          </div>
          <span className="font-serif text-xl font-bold tracking-wide text-[#FFFDF9]">
            速达外卖
          </span>
        </header>

        {/* Single Focal Headline */}
        <div className="relative z-10 my-16 lg:my-0 max-w-lg">
          <div className="w-12 h-1 rounded-full bg-brand mb-8" />
          <h1 className="font-serif text-4xl sm:text-5xl xl:text-6xl font-bold leading-[1.16] tracking-tight text-[#FFFDF9]">
            好味趁热，
            <br />
            <span className="text-[#F2A67E]">速达即至。</span>
          </h1>
          <p className="mt-6 text-base sm:text-lg text-[#D4C7BC] leading-relaxed">
            点餐、接单、配送与结算一体化外卖履约平台。
          </p>
        </div>

        {/* Quiet Footer Anchor */}
        <footer className="relative z-10 text-sm text-[#9E9084]">
          速达外卖点餐与配送系统
        </footer>
      </section>

      {/* Right Clean Auth Form */}
      <section className="lg:col-span-5 flex items-center justify-center p-6 sm:p-10 lg:p-14 bg-canvas">
        <div className="w-full max-w-[420px] editorial-card p-8 sm:p-9 shadow-lift">
          {/* Segmented Switcher */}
          <div className="grid grid-cols-2 rounded-xl bg-parchment p-1 border border-stone-subtle">
            <button
              type="button"
              onClick={() => {
                setRegisterMode(false);
                setError('');
              }}
              className={`h-10 rounded-lg text-sm font-semibold transition-all ${
                !registerMode
                  ? 'bg-white text-ink shadow-card'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              登录
            </button>
            <button
              type="button"
              onClick={() => {
                setRegisterMode(true);
                setError('');
              }}
              className={`h-10 rounded-lg text-sm font-semibold transition-all ${
                registerMode
                  ? 'bg-white text-ink shadow-card'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              注册顾客
            </button>
          </div>

          <h2 className="mt-7 text-2xl font-bold text-ink tracking-tight">
            {registerMode ? '创建顾客账号' : '欢迎回来'}
          </h2>

          <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
            <div>
              <label
                htmlFor="auth-account"
                className="block text-sm font-medium text-ink-secondary mb-2"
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
                  className="editorial-input h-12 pl-10 text-base"
                  placeholder="请输入账号"
                  value={account}
                  onChange={(e) => setAccount(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-sm font-medium text-ink-secondary mb-2"
              >
                密码
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-password"
                  type={showPwd ? 'text' : 'password'}
                  autoComplete={registerMode ? 'new-password' : 'current-password'}
                  className="editorial-input h-12 pl-10 pr-11 text-base"
                  placeholder={registerMode ? '至少 8 位密码' : '请输入密码'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-ink-muted hover:text-ink transition-colors"
                  aria-label={showPwd ? '隐藏密码' : '显示密码'}
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-crimson-soft border border-crimson-border px-4 py-3 text-sm text-crimson">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="btn-primary h-12 w-full text-base font-semibold mt-2"
            >
              <span>{submitting ? '正在提交…' : registerMode ? '注册并登录' : '登录'}</span>
              {!submitting && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
