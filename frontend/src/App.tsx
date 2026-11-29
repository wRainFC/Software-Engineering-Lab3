import {useCallback, useState} from 'react';
import {AppShell} from './components/AppShell';
import {useAuth} from './context/AuthContext';
import {useCart} from './context/CartContext';
import {ROLE_MENUS, useHashRoute} from './lib/router';
import {AdminPage} from './pages/AdminPage';
import {AuthPage} from './pages/AuthPage';
import {BrowsePage} from './pages/BrowsePage';
import {CatalogPage} from './pages/CatalogPage';
import {CheckoutPage} from './pages/CheckoutPage';
import {OrderDetailPage} from './pages/OrderDetailPage';
import {OrdersPage} from './pages/OrdersPage';
import {ReportsPage} from './pages/ReportsPage';
import {TasksPage} from './pages/TasksPage';

export function App() {
  const {actor, loading, sessionEpoch, logout} = useAuth();
  const {cartCount} = useCart();
  const {view, id, go} = useHashRoute(actor?.role ?? null);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [busyCount, setBusyCount] = useState(0);

  const triggerRefresh = useCallback(() => {
    setRefreshSignal((s) => s + 1);
  }, []);

  const handleBusyChange = useCallback((busy: boolean) => {
    setBusyCount((c) => Math.max(0, c + (busy ? 1 : -1)));
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-brand text-white flex items-center justify-center font-serif text-xl font-bold shadow-sm animate-pulse">
            速
          </div>
          <p className="text-xs text-ink-muted">正在检查会话状态…</p>
        </div>
      </div>
    );
  }

  if (!actor || !view) {
    return <AuthPage key={sessionEpoch} />;
  }

  const menuItem = ROLE_MENUS[actor.role].find((m) => m.view === view) ?? ROLE_MENUS[actor.role][0];
  const pageTitle = id ? `${menuItem.title} · 订单详情` : menuItem.title;

  const renderPage = () => {
    if (view === 'orders' || view === 'board' || view === 'dispatch') {
      if (id) {
        return (
          <OrderDetailPage
            key={`${sessionEpoch}-${view}-${id}`}
            view={view}
            orderId={id}
            refreshSignal={refreshSignal}
            onGo={go}
            onBusyChange={handleBusyChange}
          />
        );
      }
      return (
        <OrdersPage
          key={`${sessionEpoch}-${view}`}
          view={view}
          refreshSignal={refreshSignal}
          onGo={go}
          onBusyChange={handleBusyChange}
        />
      );
    }

    switch (view) {
      case 'browse':
        return (
          <BrowsePage
            key={`${sessionEpoch}-browse`}
            refreshSignal={refreshSignal}
            onGo={go}
            onBusyChange={handleBusyChange}
          />
        );
      case 'checkout':
        return (
          <CheckoutPage
            key={`${sessionEpoch}-checkout`}
            refreshSignal={refreshSignal}
            onGo={go}
            onBusyChange={handleBusyChange}
          />
        );
      case 'tasks':
        return (
          <TasksPage
            key={`${sessionEpoch}-tasks`}
            refreshSignal={refreshSignal}
            onBusyChange={handleBusyChange}
          />
        );
      case 'catalog':
        return (
          <CatalogPage
            key={`${sessionEpoch}-catalog`}
            refreshSignal={refreshSignal}
            onBusyChange={handleBusyChange}
          />
        );
      case 'admin':
        return (
          <AdminPage
            key={`${sessionEpoch}-admin`}
            refreshSignal={refreshSignal}
            onBusyChange={handleBusyChange}
          />
        );
      case 'reports':
        return (
          <ReportsPage
            key={`${sessionEpoch}-reports`}
            refreshSignal={refreshSignal}
            onBusyChange={handleBusyChange}
          />
        );
      default:
        return null;
    }
  };

  return (
    <AppShell
      actor={actor}
      activeView={view}
      title={pageTitle}
      refreshing={busyCount > 0}
      cartCount={actor.role === 'CUSTOMER' ? cartCount : 0}
      onNavigate={go}
      onRefresh={triggerRefresh}
      onLogout={logout}
    >
      {renderPage()}
    </AppShell>
  );
}
