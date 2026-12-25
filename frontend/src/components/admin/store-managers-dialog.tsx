'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { StatusBadge } from '@/components/admin/status-badge';
import { getApiErrorMessage } from '@/lib/api-error';
import { adminStoreService } from '@/services/admin.service';
import type { StoreBranch } from '@/types';

const inputClass =
  'h-10 w-full rounded-lg border border-[#e2e8f0] bg-white px-3 text-sm text-[#0f172a] placeholder:text-[#94a3b8] focus:border-[#0f172a] focus:outline-none';

export function StoreManagersDialog({
  store,
  onOpenChange,
}: {
  store: StoreBranch | null;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const storeId = store?.id ?? '';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const { data: detail, isLoading } = useQuery({
    queryKey: ['admin-stores', 'detail', storeId],
    queryFn: () => adminStoreService.getById(storeId),
    enabled: Boolean(storeId),
  });

  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['admin-stores'] });

  const create = useMutation({
    mutationFn: () =>
      adminStoreService.createManager(storeId, {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
      }),
    onSuccess: () => {
      toast.success('Manager added');
      setName('');
      setEmail('');
      setPassword('');
      refresh();
    },
    onError: (error) => toast.error(getApiErrorMessage(error, 'Failed to add manager')),
  });

  const toggle = useMutation({
    mutationFn: (m: { id: string; isActive: boolean }) =>
      adminStoreService.updateManager(storeId, m.id, { isActive: !m.isActive }),
    onSuccess: refresh,
    onError: (error) => toast.error(getApiErrorMessage(error, 'Failed to update manager')),
  });

  const resetPassword = useMutation({
    mutationFn: (m: { id: string; password: string }) =>
      adminStoreService.updateManager(storeId, m.id, { password: m.password }),
    onSuccess: () => toast.success('Password updated'),
    onError: (error) => toast.error(getApiErrorMessage(error, 'Failed to update password')),
  });

  const remove = useMutation({
    mutationFn: (managerId: string) => adminStoreService.deleteManager(storeId, managerId),
    onSuccess: () => {
      toast.success('Manager removed');
      refresh();
    },
    onError: (error) => toast.error(getApiErrorMessage(error, 'Failed to remove manager')),
  });

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !password) {
      toast.error('Name, email and password are required');
      return;
    }
    create.mutate();
  };

  const managers = detail?.managers ?? [];

  return (
    <Dialog open={Boolean(store)} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Managers · {store?.name}</DialogTitle>
          <DialogDescription>
            Store managers sign in at the admin login and only see this store&apos;s orders and dispatches.
          </DialogDescription>
        </DialogHeader>

        <div className="divide-y divide-[#e2e8f0] rounded-lg border border-[#e2e8f0]">
          {isLoading ? (
            <p className="p-4 text-sm text-[#94a3b8]">Loading...</p>
          ) : managers.length === 0 ? (
            <p className="p-4 text-sm text-[#94a3b8]">No managers yet.</p>
          ) : (
            managers.map((m) => (
              <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#0f172a]">{m.name}</p>
                  <p className="truncate text-xs text-[#64748b]">{m.email}</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge variant={m.isActive ? 'active' : 'inactive'}>
                    {m.isActive ? 'Active' : 'Disabled'}
                  </StatusBadge>
                  <button
                    type="button"
                    onClick={() => {
                      const next = window.prompt(`New password for ${m.email}`);
                      if (next) resetPassword.mutate({ id: m.id, password: next });
                    }}
                    className="h-8 rounded-md border border-[#e2e8f0] px-2.5 text-xs font-medium text-[#475569] hover:bg-[#f8fafc]"
                  >
                    Reset password
                  </button>
                  <button
                    type="button"
                    onClick={() => toggle.mutate(m)}
                    className="h-8 rounded-md border border-[#e2e8f0] px-2.5 text-xs font-medium text-[#475569] hover:bg-[#f8fafc]"
                  >
                    {m.isActive ? 'Disable' : 'Enable'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Remove ${m.name}?`)) remove.mutate(m.id);
                    }}
                    className="h-8 rounded-md border border-red-200 px-2.5 text-xs font-medium text-red-600 hover:bg-red-50"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-3">
          <input className={inputClass} placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
          <input
            className={inputClass}
            placeholder="Email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <input
            className={inputClass}
            placeholder="Password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={create.isPending}
              className="h-10 rounded-lg bg-[#0f172a] px-4 text-sm font-semibold text-white hover:bg-[#1e293b] disabled:opacity-60"
            >
              {create.isPending ? 'Adding...' : 'Add manager'}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
