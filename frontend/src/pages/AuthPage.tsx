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
    <div className="min-h-screen flex flex-col bg-[#F4EDDB] text-[#1F1B18]">
      {/* Top Broadsheet Masthead */}
      <header className="h-16 px-6 sm:px-10 lg:px-14 border-b border-[#1F1B18]/15 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center justify-center w-8 h-8 rounded-md bg-[#C94B26] text-[#FFFDF8] font-serif text-lg font-bold shadow-[2px_2px_0_#1F1B18]">
            速
          </span>
          <span className="font-serif text-xl font-bold tracking-wider text-[#1F1B18]">
            速达外卖
          </span>
        </div>
        <span className="text-sm font-medium tracking-wide text-[#5C534A]">
          现做热餐 · 即时送达
        </span>
      </header>

      {/* Main Editorial Poster + Counter Sign-In Grid */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12">
        {/* Left: Print-Poster Art Stage */}
        <section className="lg:col-span-7 lg:border-r border-b lg:border-b-0 border-[#1F1B18]/15 px-6 sm:px-10 lg:px-14 py-10 lg:py-12 flex flex-col justify-between">
          {/* Monumental Poster Headline + Vertical Vermilion Seal */}
          <div className="flex items-start justify-between gap-6">
            <div>
              <h1 className="font-serif text-6xl sm:text-7xl xl:text-[84px] font-bold tracking-tight leading-[1.04] text-[#1F1B18]">
                趁热吃<span className="text-[#C94B26]">。</span>
              </h1>
              <p className="mt-4 text-base sm:text-lg text-[#554B42] max-w-md leading-relaxed">
                点餐、出餐与配送步步清晰，把刚出锅的一餐稳稳送到手边。
              </p>
            </div>

            {/* Traditional Vertical Vermilion Chop Stamp */}
            <div
              aria-hidden="true"
              className="hidden sm:flex items-center justify-center border-2 border-[#C94B26] text-[#C94B26] rounded-sm px-2 py-2.5 font-serif text-sm font-bold tracking-[0.28em] select-none shrink-0"
              style={{writingMode: 'vertical-rl'}}
            >
              热食速达
            </div>
          </div>

          {/* Seamless Screenprint Hero Artwork */}
          <div className="mt-6 lg:mt-4 flex-1 flex items-center justify-center">
            <img
              src={heroBistro}
              alt="热气腾腾的红烧牛肉面与外带餐袋版画插图"
              className="w-full max-w-[540px] h-auto object-contain mix-blend-multiply select-none pointer-events-none"
            />
          </div>
        </section>

        {/* Right: Letterpress Counter Sign-In Column */}
        <section className="lg:col-span-5 bg-[#F9F4E8] px-6 sm:px-12 lg:px-14 py-12 flex flex-col justify-center">
          <div className="w-full max-w-[380px] mx-auto">
            {/* Typographic Underline Tabs */}
            <div className="flex items-center gap-8 border-b border-[#1F1B18]/15">
              <button
                type="button"
                onClick={() => {
                  setRegisterMode(false);
                  setError('');
                }}
                className={`pb-3.5 text-lg font-serif font-bold transition-colors relative ${
                  !registerMode ? 'text-[#1F1B18]' : 'text-[#8C8277] hover:text-[#1F1B18]'
                }`}
              >
                登录
                {!registerMode && (
                  <span className="absolute left-0 right-0 -bottom-[1px] h-[2.5px] bg-[#C94B26]" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setRegisterMode(true);
                  setError('');
                }}
                className={`pb-3.5 text-lg font-serif font-bold transition-colors relative ${
                  registerMode ? 'text-[#1F1B18]' : 'text-[#8C8277] hover:text-[#1F1B18]'
                }`}
              >
                注册顾客
                {registerMode && (
                  <span className="absolute left-0 right-0 -bottom-[1px] h-[2.5px] bg-[#C94B26]" />
                )}
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-8 space-y-6" noValidate>
              <div>
                <label
                  htmlFor="auth-account"
                  className="block text-sm font-semibold text-[#1F1B18] mb-2"
                >
                  账号
                </label>
                <input
                  id="auth-account"
                  type="text"
                  autoComplete="username"
                  autoFocus
                  className="w-full h-12 rounded-lg border-[1.5px] border-[#1F1B18]/25 bg-[#FFFDF8] px-4 text-base text-[#1F1B18] placeholder:text-[#9A8F83] transition-colors focus:outline-none focus:border-[#1F1B18]"
                  placeholder="请输入账号"
                  value={account}
                  onChange={(e) => setAccount(e.target.value)}
                />
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-sm font-semibold text-[#1F1B18] mb-2"
                >
                  密码
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPwd ? 'text' : 'password'}
                    autoComplete={registerMode ? 'new-password' : 'current-password'}
                    className="w-full h-12 rounded-lg border-[1.5px] border-[#1F1B18]/25 bg-[#FFFDF8] px-4 pr-12 text-base text-[#1F1B18] placeholder:text-[#9A8F83] transition-colors focus:outline-none focus:border-[#1F1B18]"
                    placeholder={registerMode ? '至少 8 位密码' : '请输入密码'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-[#7A7066] hover:text-[#1F1B18] transition-colors"
                    aria-label={showPwd ? '隐藏密码' : '显示密码'}
                  >
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="rounded-lg bg-[#FDECEB] border border-[#C94B26]/40 px-4 py-3 text-sm text-[#B42318]">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-12 rounded-lg bg-[#C94B26] text-[#FFFDF8] text-base font-semibold border-[1.5px] border-[#1F1B18] shadow-[3px_3px_0_#1F1B18] hover:bg-[#B7401E] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[1px_1px_0_#1F1B18] transition-all inline-flex items-center justify-center gap-2 disabled:opacity-50 disabled:pointer-events-none"
              >
                <span>{submitting ? '正在提交…' : registerMode ? '注册并进入' : '进入系统'}</span>
                {!submitting && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          </div>
        </section>
      </main>
    </div>
  );
}
