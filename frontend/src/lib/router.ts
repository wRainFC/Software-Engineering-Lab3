import {useCallback, useEffect, useState} from 'react';
import type {Role} from '../types/api';

export interface RouteState {
  view: string;
  id: string | null;
}

export const ROLE_MENUS: Record<Role, {view: string; title: string}[]> = {
  CUSTOMER: [
    {view: 'browse', title: '选店点餐'},
    {view: 'checkout', title: '购物车与结算'},
    {view: 'orders', title: '我的订单'},
  ],
  MERCHANT: [
    {view: 'catalog', title: '店铺与菜品'},
    {view: 'board', title: '订单履约看板'},
    {view: 'reports', title: '统计与日志'},
  ],
  RIDER: [{view: 'tasks', title: '我的配送任务'}],
  ADMIN: [
    {view: 'dispatch', title: '配送与退款'},
    {view: 'admin', title: '账号与店铺'},
    {view: 'reports', title: '统计与日志'},
  ],
};

function parseHash(): RouteState {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const [view = '', id = ''] = raw.split('/');
  return {view, id: id || null};
}

export function navigate(route: string) {
  const target = '#' + route.replace(/^#/, '');
  if (window.location.hash !== target) {
    window.location.hash = target;
  } else {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }
}

export function useHashRoute(role: Role | null): RouteState & {go: (route: string) => void} {
  const [raw, setRaw] = useState<RouteState>(parseHash);

  useEffect(() => {
    const onHash = () => setRaw(parseHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const go = useCallback((route: string) => {
    navigate(route);
  }, []);

  if (!role) {
    return {view: '', id: null, go};
  }

  const allowed = ROLE_MENUS[role];
  if (!allowed.some((m) => m.view === raw.view)) {
    return {view: allowed[0].view, id: null, go};
  }
  return {...raw, go};
}
