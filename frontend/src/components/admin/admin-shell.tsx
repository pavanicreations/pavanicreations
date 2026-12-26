'use client';

import { Suspense, useState, useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useQuery } from '@tanstack/react-query';
import { useRouter, usePathname } from 'next/navigation';
import { adminAuthService } from '@/services/admin.service';
import { AdminSidebar } from '@/components/admin/admin-sidebar';
import { NetworkGuard } from '@/components/network-guard';
import { AdminRealtimeSync } from '@/components/admin/admin-realtime-sync';
import { isStoreManagerPathAllowed, STORE_MANAGER_ROLE } from '@/lib/use-admin-me';
import { STAFF_LOGIN_PATH, staffHomePath } from '@/lib/staff-paths';

function storeManagerDestination(pathname: string): string {
  if (pathname.startsWith('/admin')) {
    const storePath = pathname === '/admin' ? '/store/orders' : pathname.replace(/^\/admin/, '/store');
    return isStoreManagerPathAllowed(storePath) ? storePath : staffHomePath(STORE_MANAGER_ROLE);
  }
  return isStoreManagerPathAllowed(pathname) ? pathname : staffHomePath(STORE_MANAGER_ROLE);
}

function AdminAuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { data, isLoading, isError } = useQuery({
    queryKey: ['admin-me'],
    queryFn: () => adminAuthService.me(),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  const isStoreManager = data?.admin?.role === STORE_MANAGER_ROLE;
  const storeRedirect =
    isStoreManager && storeManagerDestination(pathname) !== pathname
      ? storeManagerDestination(pathname)
      : null;

  useEffect(() => {
    if (storeRedirect) router.replace(storeRedirect);
  }, [storeRedirect, router]);

  if (isLoading || storeRedirect) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-600 border-t-transparent" />
      </div>
    );
  }

  if (isError || !data?.admin) {
    if (typeof window !== 'undefined') {
      router.replace(STAFF_LOGIN_PATH);
    }
    return null;
  }

  return <>{children}</>;
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 0,
            gcTime: 15 * 60 * 1000,
            retry: 1,
            refetchOnMount: true,
            refetchOnWindowFocus: true,
            refetchOnReconnect: true,
            refetchInterval: 10 * 1000, // Background refresh every 10 seconds
          },
        },
      }),
  );

  useEffect(() => {
    const handleAction = () => {
      void queryClient.invalidateQueries();
    };

    window.addEventListener('admin-action-succeeded', handleAction);
    return () => {
      window.removeEventListener('admin-action-succeeded', handleAction);
    };
  }, [queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <AdminAuthGuard>
        <AdminRealtimeSync />
        <NetworkGuard />
        <Suspense fallback={null}>
          <AdminSidebar />
        </Suspense>
        <div className="lg:pl-[12.5rem]">
          <main className="p-6 lg:p-8">{children}</main>
        </div>
      </AdminAuthGuard>
    </QueryClientProvider>
  );
}
