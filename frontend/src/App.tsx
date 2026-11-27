import {useCallback, useState} from 'react';
import {AppShell} from './components/AppShell';
import {useAuth} from './context/AuthContext';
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
  const {view, id, go} = useHashRoute(actor?.role ?? null);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const triggerRefresh = useCallback(() => {
    setRefreshSignal((s) => s + 1);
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

  if (!actor) {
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
            onBusyChange={setRefreshing}
          />
        );
      }
      return (
        <OrdersPage
          key={`${sessionEpoch}-${view}`}
          view={view}
          refreshSignal={refreshSignal}
          onGo={go}
          onBusyChange={setRefreshing}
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
            onBusyChange={setRefreshing}
          />
        );
      case 'checkout':
        return (
          <CheckoutPage
            key={`${sessionEpoch}-checkout`}
            refreshSignal={refreshSignal}
            onGo={go}
            onBusyChange={setRefreshing}
          />
        );
      case 'tasks':
        return (
          <TasksPage
            key={`${sessionEpoch}-tasks`}
            refreshSignal={refreshSignal}
            onBusyChange={setRefreshing}
          />
        );
      case 'catalog':
        return (
          <CatalogPage
            key={`${sessionEpoch}-catalog`}
            refreshSignal={refreshSignal}
            onBusyChange={setRefreshing}
          />
        );
      case 'admin':
        return (
          <AdminPage
            key={`${sessionEpoch}-admin`}
            refreshSignal={refreshSignal}
            onBusyChange={setRefreshing}
          />
        );
      case 'reports':
        return (
          <ReportsPage
            key={`${sessionEpoch}-reports`}
            refreshSignal={refreshSignal}
            onBusyChange={setRefreshing}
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
      refreshing={refreshing}
      onNavigate={go}
      onRefresh={triggerRefresh}
      onLogout={logout}
    >
      {renderPage()}
    </AppShell>
  );
}
