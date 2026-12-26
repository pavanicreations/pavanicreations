'use client';

import { useQuery } from '@tanstack/react-query';
import { adminAuthService, adminStoreService } from '@/services/admin.service';
import { STORE_MANAGER_ROLE } from '@/lib/staff-paths';

export { STORE_MANAGER_ROLE };

const STORE_MANAGER_SUFFIXES = ['/orders', '/dispatches', '/stock', '/password'] as const;

/** Pages a store manager may open; everything else is full-admin only. */
export function isStoreManagerPathAllowed(pathname: string): boolean {
  const base = pathname.startsWith('/store') ? '/store' : pathname.startsWith('/admin') ? '/admin' : null;
  if (!base) return false;
  return STORE_MANAGER_SUFFIXES.some(
    (suffix) => pathname === `${base}${suffix}` || pathname.startsWith(`${base}${suffix}/`),
  );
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
