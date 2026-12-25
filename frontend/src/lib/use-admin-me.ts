'use client';

import { useQuery } from '@tanstack/react-query';
import { adminAuthService, adminStoreService } from '@/services/admin.service';

export const STORE_MANAGER_ROLE = 'store_manager';

/** Admin pages a store manager may open; everything else is full-admin only. */
export const STORE_MANAGER_PATHS = ['/admin/orders', '/admin/dispatches', '/admin/stock'] as const;

export function isStoreManagerPathAllowed(pathname: string): boolean {
  return STORE_MANAGER_PATHS.some((base) => pathname === base || pathname.startsWith(`${base}/`));
}

export function useAdminMe() {
  const { data } = useQuery({
    queryKey: ['admin-me'],
    queryFn: () => adminAuthService.me(),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
  const admin = data?.admin ?? null;
  const isStoreManager = admin?.role === STORE_MANAGER_ROLE;
  return { admin, isStoreManager };
}

/** Stores visible to the current admin: all for full admins, their own for a store manager. */
export function useVisibleStores(enabled = true) {
  return useQuery({
    queryKey: ['admin-stores', 'mine'],
    queryFn: () => adminStoreService.mine(),
    staleTime: 60 * 1000,
    enabled,
  });
}
