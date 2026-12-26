import { apiGet, apiPost } from '@/lib/api';

export interface StoreCustomer {
  id: string;
  name: string;
  /** Optional — email/Google accounts don't have one until they place an order. */
  phone: string | null;
  email: string | null;
}

export const customerAuthService = {
  register: (data: { name: string; email: string; password: string }) =>
    apiPost<{ customer: StoreCustomer }>('/customer-auth/register', data),

  login: (data: { identifier: string; password: string }) =>
    apiPost<{ customer: StoreCustomer }>('/customer-auth/login', data),

  /** `credential` is the ID token returned by Google Identity Services. */
  google: (credential: string) =>
    apiPost<{ customer: StoreCustomer }>('/customer-auth/google', { credential }),

  me: () => apiGet<{ customer: StoreCustomer }>('/customer-auth/me'),

  logout: () => apiPost<null>('/customer-auth/logout'),

  logoutAll: () => apiPost<null>('/customer-auth/logout-all'),

  changePassword: (data: {
    currentPassword?: string;
    newPassword: string;
    confirmPassword: string;
  }) => apiPost<null>('/customer-auth/change-password', data),
};
