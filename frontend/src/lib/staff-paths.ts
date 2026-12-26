export const STORE_MANAGER_ROLE = 'store_manager';
export const STAFF_LOGIN_PATH = '/login';

export function isStaffConsolePath(pathname: string): boolean {
  return pathname.startsWith('/admin') || pathname.startsWith('/store');
}

export function isStaffAppPath(pathname: string): boolean {
  return isStaffConsolePath(pathname);
}

export function staffBasePath(pathname: string): '/admin' | '/store' {
  return pathname.startsWith('/store') ? '/store' : '/admin';
}

export function staffHomePath(role?: string | null): string {
  return role === STORE_MANAGER_ROLE ? '/store/orders' : '/admin';
}

export function toStaffPath(pathname: string, href: string): string {
  const base = staffBasePath(pathname);
  if (href === '/admin' || href === '/store') return base;
  return href.replace(/^\/(admin|store)/, base);
}
