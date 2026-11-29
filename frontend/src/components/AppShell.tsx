import {
  BarChart3,
  Bike,
  ClipboardList,
  Kanban,
  LogOut,
  Menu,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Store,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import {useState, type ReactNode} from 'react';
import {ROLE_META} from '../lib/format';
import {ROLE_MENUS} from '../lib/router';
import type {Actor, RouteView} from '../types/api';

const VIEW_ICONS: Record<RouteView, typeof Store> = {
  browse: UtensilsCrossed,
  checkout: ShoppingBag,
  orders: ClipboardList,
  catalog: Store,
  board: Kanban,
  reports: BarChart3,
  tasks: Bike,
  dispatch: ClipboardList,
  admin: ShieldCheck,
};

export function AppShell({
  actor,
  activeView,
  title,
  refreshing,
  cartCount = 0,
  onNavigate,
  onRefresh,
  onLogout,
  children,
}: {
  actor: Actor;
  activeView: RouteView;
  title: string;
  refreshing: boolean;
  cartCount?: number;
  onNavigate: (view: RouteView) => void;
  onRefresh: () => void;
  onLogout: () => void;
  children: ReactNode;
}) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const menus = ROLE_MENUS[actor.role];
  const roleMeta = ROLE_META[actor.role];

  const navContent = (
    <div className="flex flex-col h-full">
      <div className="px-4 pt-5 pb-4 border-b border-stone-line/70">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-brand text-white flex items-center justify-center font-serif text-lg font-bold shadow-sm">
            速
          </div>
          <div>
            <div className="font-serif text-base font-bold tracking-tight text-ink leading-tight">
              速达外卖
            </div>
            <div className="text-[10px] uppercase tracking-[0.16em] text-ink-muted">
              SUDA DELIVERY
            </div>
          </div>
        </div>
        <div className="mt-3.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${roleMeta.badgeClass}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${roleMeta.accentBar}`} />
            {roleMeta.label}
          </span>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1">
        {menus.map((item) => {
          const Icon = VIEW_ICONS[item.view];
          const active = item.view === activeView;
          const showBadge = item.view === 'checkout' && cartCount > 0;
          return (
            <button
              key={item.view}
              type="button"
              onClick={() => {
                onNavigate(item.view);
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-center gap-3 rounded-xl px-3.5 h-10 text-sm transition-colors ${
                active
                  ? 'bg-white text-brand-deep font-semibold shadow-card border border-stone-line'
                  : 'text-ink-secondary hover:bg-white/60 hover:text-ink'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-brand' : 'text-ink-muted'}`} />
              <span className="flex-1 text-left truncate">{item.title}</span>
              {showBadge && (
                <span className="rounded-full bg-brand text-white px-2 py-0.5 text-[11px] font-semibold tabular leading-none">
                  {cartCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-3 mt-auto">
        <div className="rounded-2xl bg-ivory border border-stone-line p-3 flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-full bg-brand-soft text-brand-deep border border-brand-border flex items-center justify-center text-sm font-semibold uppercase shrink-0">
            {actor.account.slice(0, 1)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium text-ink truncate">{actor.account}</div>
            <div className="text-[11px] text-ink-muted">{roleMeta.short}</div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="rounded-lg p-1.5 text-ink-muted hover:text-crimson hover:bg-crimson-soft transition-colors"
            title="退出登录"
            aria-label="退出登录"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-canvas">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-60 shrink-0 bg-parchment/75 border-r border-stone-line sticky top-0 h-screen">
        {navContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden bg-ink/35 backdrop-blur-[1px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileNavOpen(false);
          }}
        >
          <aside className="w-64 max-w-[82vw] h-full bg-parchment border-r border-stone-line shadow-modal relative">
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="absolute top-4 right-3 rounded-lg p-1.5 text-ink-secondary hover:bg-white/70"
              aria-label="关闭菜单"
            >
              <X className="w-4 h-4" />
            </button>
            {navContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-16 bg-canvas/90 backdrop-blur-md border-b border-stone-subtle px-4 sm:px-7 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden rounded-xl p-2 border border-stone-line bg-white text-ink-secondary hover:text-ink"
              aria-label="打开菜单"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-ink truncate">
              {title}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!refreshing) onRefresh();
              }}
              className="btn-secondary btn-sm"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 transition-transform ${refreshing ? 'animate-spin text-brand' : ''}`}
              />
              <span>刷新</span>
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-7 py-6 max-w-[1360px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
