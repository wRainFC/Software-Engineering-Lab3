import {ArrowRight, Eye, EyeOff} from 'lucide-react';
import {useState, type FormEvent} from 'react';
import heroBistro from '../assets/hero-bistro.webp';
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
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-parchment text-ink">
      {/* Left: Pure Poster Visual Stage */}
      <section className="lg:col-span-7 px-8 sm:px-14 lg:px-16 py-10 sm:py-12 flex flex-col items-center justify-center text-center">
        <div className="flex items-center justify-center gap-4 sm:gap-5">
          <span className="inline-flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-brand text-ivory font-serif text-3xl sm:text-4xl font-bold border-2 border-ink shadow-[4px_4px_0_#1F1B18] shrink-0">
            速
          </span>
          <h1 className="font-serif text-5xl sm:text-6xl xl:text-[68px] font-bold tracking-wider leading-none text-ink">
            速达外卖
          </h1>
        </div>

        <img
          src={heroBistro}
          alt="热气腾腾的红烧牛肉面与外带餐袋版画插图"
          className="mt-5 w-full max-w-[560px] h-auto object-contain mix-blend-multiply select-none pointer-events-none"
        />

        <p className="mt-2 font-serif text-2xl sm:text-3xl font-bold tracking-[0.22em] text-brand">
          趁热吃。
        </p>
      </section>

      {/* Right: Clean Letterpress Sign-In Column */}
      <section className="lg:col-span-5 lg:border-l border-t lg:border-t-0 border-ink/10 bg-canvas px-8 sm:px-14 py-12 flex items-center justify-center">
        <div className="w-full max-w-[360px]">
          <div className="flex items-center gap-8 border-b border-ink/15">
            <button
              type="button"
              onClick={() => {
                setRegisterMode(false);
                setError('');
              }}
              className={`pb-3.5 text-lg font-serif font-bold transition-colors relative ${
                !registerMode ? 'text-ink' : 'text-ink-muted hover:text-ink'
              }`}
            >
              登录
              {!registerMode && (
                <span className="absolute left-0 right-0 -bottom-[1px] h-[2.5px] bg-brand" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setRegisterMode(true);
                setError('');
              }}
              className={`pb-3.5 text-lg font-serif font-bold transition-colors relative ${
                registerMode ? 'text-ink' : 'text-ink-muted hover:text-ink'
              }`}
            >
              注册
              {registerMode && (
                <span className="absolute left-0 right-0 -bottom-[1px] h-[2.5px] bg-brand" />
              )}
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-8 space-y-6" noValidate>
            <div>
              <label htmlFor="auth-account" className="block text-sm font-semibold text-ink mb-2">
                账号
              </label>
              <input
                id="auth-account"
                type="text"
                autoComplete="username"
                autoFocus
                className="w-full h-12 rounded-lg border-[1.5px] border-ink/25 bg-ivory px-4 text-base text-ink placeholder:text-ink-muted transition-colors focus:outline-none focus:border-ink"
                placeholder="请输入账号"
                value={account}
                onChange={(e) => setAccount(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-sm font-semibold text-ink mb-2">
                密码
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPwd ? 'text' : 'password'}
                  autoComplete={registerMode ? 'new-password' : 'current-password'}
                  className="w-full h-12 rounded-lg border-[1.5px] border-ink/25 bg-ivory px-4 pr-12 text-base text-ink placeholder:text-ink-muted transition-colors focus:outline-none focus:border-ink"
                  placeholder={registerMode ? '至少 8 位密码' : '请输入密码'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-ink-secondary hover:text-ink transition-colors"
                  aria-label={showPwd ? '隐藏密码' : '显示密码'}
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-lg bg-crimson-soft border border-crimson-border px-4 py-3 text-sm text-crimson">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-12 rounded-lg bg-brand text-ivory text-base font-semibold border-[1.5px] border-ink shadow-[3px_3px_0_#1F1B18] hover:bg-brand-hover active:translate-x-[2px] active:translate-y-[2px] active:shadow-[1px_1px_0_#1F1B18] transition-all inline-flex items-center justify-center gap-2 disabled:opacity-50 disabled:pointer-events-none"
            >
              <span>{submitting ? '正在提交…' : registerMode ? '注册并进入' : '进入系统'}</span>
              {!submitting && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
