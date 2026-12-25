/** Admin account limited to one store's orders and shipping. */
export const STORE_MANAGER_ROLE = 'store_manager';

export function isStoreManagerRole(role: string | undefined | null): boolean {
  return role === STORE_MANAGER_ROLE;
}
