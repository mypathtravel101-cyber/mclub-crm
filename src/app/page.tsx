'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAppStore } from '@/store/app';
import { getToken, removeToken } from '@/lib/api-helpers';
import { Sidebar } from '@/components/crm/Sidebar';
import { DashboardPage } from '@/components/crm/DashboardPage';
import { ProductsPage } from '@/components/crm/ProductsPage';
import { CustomersPage } from '@/components/crm/CustomersPage';
import { CustomerDetailPage } from '@/components/crm/CustomerDetailPage';
import { OrdersPage } from '@/components/crm/OrdersPage';
import { CommissionsPage } from '@/components/crm/CommissionsPage';
import { EventsPage } from '@/components/crm/EventsPage';
import { NoticesPage } from '@/components/crm/NoticesPage';
import { SettingsPage } from '@/components/crm/SettingsPage';
import { ProductDetailPage } from '@/components/crm/ProductDetailPage';
import { SubProductsPage } from '@/components/crm/SubProductsPage';
import { UsersPage } from '@/components/crm/UsersPage';
import { Button } from '@/components/ui/button';
import { Menu, RefreshCw } from 'lucide-react';
import { fetchWithAuth } from '@/lib/api-helpers';

function Header() {
  const { user, currentPage, setSidebarOpen, unreadNoticeCount, setCurrentPage } = useAppStore();
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<string | null>(null);

  const handleSync = async () => {
    if (syncing) return;
    setSyncing(true);
    setSyncResult(null);
    try {
      const res = await fetchWithAuth('/api/sync', { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        const s = data.synced;
        setSyncResult(`✅ 已同步 ${s.users} 用戶、${s.customers} 客戶、${s.orders} 訂單`);
        setTimeout(() => setSyncResult(null), 4000);
      } else {
        setSyncResult('❌ 同步失敗：' + (data.error || '未知錯誤'));
        setTimeout(() => setSyncResult(null), 4000);
      }
    } catch {
      setSyncResult('❌ 網絡錯誤');
      setTimeout(() => setSyncResult(null), 4000);
    } finally {
      setSyncing(false);
    }
  };

  const PAGE_TITLES: Record<string, string> = {
    dashboard: '儀表板',
    products: '產品管理',
    customers: '客戶管理',
    'customer-detail': '客戶詳情',
    orders: '訂單管理',
    commissions: '佣金管理',
    events: '活動管理',
    users: '用戶管理',
    notices: '📢 群組公告',
    settings: '系統設定',
    'product-detail': '產品詳情',
    'sub-products': '子產品',
  };

  return (
    <header className="flex h-16 items-center justify-between border-b border-border bg-card px-4 lg:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          className="shrink-0 lg:hidden"
          onClick={() => setSidebarOpen(true)}
        >
          <Menu className="h-5 w-5" />
        </Button>
        <h2 className="truncate text-lg font-semibold">
          {currentPage === 'customer-detail' ? '客戶詳情' : PAGE_TITLES[currentPage]}
        </h2>
        {currentPage !== 'notices' && unreadNoticeCount > 0 && (
          <button
            className="relative flex shrink-0 items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-100 transition-colors cursor-pointer"
            onClick={() => setCurrentPage('notices')}
          >
            <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
            {unreadNoticeCount > 99 ? '99+' : unreadNoticeCount} 則未讀公告
          </button>
        )}
      </div>
      <div className="flex items-center gap-2">
        {user?.role === 'admin' && (
          <div className="relative flex items-center">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 text-xs"
              onClick={handleSync}
              disabled={syncing}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? '同步中...' : 'Sync Data'}
            </Button>
            {syncResult && (
              <div className="absolute right-0 top-full mt-2 w-72 rounded-lg border bg-popover p-3 text-xs shadow-lg z-50">
                {syncResult}
              </div>
            )}
          </div>
        )}
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-100 text-amber-700 font-bold text-sm">
          {user?.name.charAt(0)}
        </div>
      </div>
    </header>
  );
}

function PageContent() {
  const { currentPage, selectedCustomerId, setCurrentPage, setSelectedCustomerId } = useAppStore();

  switch (currentPage) {
    case 'dashboard':
      return <DashboardPage />;
    case 'products':
      return <ProductsPage />;
    case 'customers':
      return <CustomersPage />;
    case 'customer-detail':
      return selectedCustomerId ? (
        <CustomerDetailPage
          customerId={selectedCustomerId}
          onBack={() => {
            setSelectedCustomerId(null);
            setCurrentPage('customers');
          }}
        />
      ) : (
        <CustomersPage />
      );
    case 'orders':
      return <OrdersPage />;
    case 'commissions':
      return <CommissionsPage />;
    case 'events':
      return <EventsPage />;
    case 'users':
      return <UsersPage />;
    case 'notices':
      return <NoticesPage />;
    case 'settings':
      return <SettingsPage />;
    case 'product-detail':
      return <ProductDetailPage />;
    case 'sub-products':
      return <SubProductsPage />;
    default:
      return <DashboardPage />;
  }
}

export default function Home() {
  const router = useRouter();
  const { user, setUser } = useAppStore();
  const [checking, setChecking] = useState(true);

  // Check auth on mount — single, clean flow
  const checkAuth = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setChecking(false);
      return; // No token — will redirect below
    }
    try {
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setUser(data);
      } else {
        removeToken();
      }
    } catch {
      // Network error — don't clear token, just stop checking
    } finally {
      setChecking(false);
    }
  }, [setUser]);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  // Redirect to login when check is done and no user
  useEffect(() => {
    if (!checking && !user) {
      router.replace('/login');
    }
  }, [checking, user, router]);

  if (checking || !user) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="text-muted-foreground">載入中...</div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-background">
      <Sidebar />
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header />
        <main className="flex-1 overflow-y-auto p-4 lg:p-6">
          <PageContent />
        </main>
      </div>
    </div>
  );
}