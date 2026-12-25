'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Store } from 'lucide-react';
import { toast } from 'sonner';
import { getApiErrorMessage } from '@/lib/api-error';
import { adminStoreService } from '@/services/admin.service';
import type { StoreBranch } from '@/types';
import { StatCard } from '@/components/admin/stat-card';
import { StatusBadge } from '@/components/admin/status-badge';
import { AdminTableSkeleton } from '@/components/admin/loading-skeletons';
import { AdminTable, AdminTableCard, AdminTableHead, AdminTh, AdminTd } from '@/components/admin/data-table';
import { StoreFormDialog } from '@/components/admin/store-form-dialog';
import { StoreManagersDialog } from '@/components/admin/store-managers-dialog';

const actionClass =
  'h-8 rounded-md border border-[#e2e8f0] px-2.5 text-xs font-medium text-[#475569] hover:bg-[#f8fafc] disabled:opacity-50';

export default function AdminStoresPage() {
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<StoreBranch | null>(null);
  const [managing, setManaging] = useState<StoreBranch | null>(null);

  const { data: stores = [], isLoading } = useQuery({
    queryKey: ['admin-stores', 'all'],
    queryFn: () => adminStoreService.list(true),
  });

  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['admin-stores'] });

  const setDefault = useMutation({
    mutationFn: (id: string) => adminStoreService.setDefault(id),
    onSuccess: () => {
      toast.success('Default store updated — new orders go here');
      refresh();
    },
    onError: (error) => toast.error(getApiErrorMessage(error, 'Failed to set default store')),
  });

  const syncPickup = useMutation({
    mutationFn: (id: string) => adminStoreService.syncShiprocket(id),
    onSuccess: (store) => {
      toast.success(`Shiprocket pickup "${store.shiprocketPickupLocation}" is ready`);
      refresh();
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, 'Shiprocket pickup sync failed'));
      refresh();
    },
  });

  const toggleActive = useMutation({
    mutationFn: (store: StoreBranch) => adminStoreService.update(store.id, { isActive: !store.isActive }),
    onSuccess: refresh,
    onError: (error) => toast.error(getApiErrorMessage(error, 'Failed to update store')),
  });

  const remove = useMutation({
    mutationFn: (id: string) => adminStoreService.delete(id),
    onSuccess: () => {
      toast.success('Store deleted');
      refresh();
    },
    onError: (error) => toast.error(getApiErrorMessage(error, 'Failed to delete store')),
  });

  const activeCount = stores.filter((s) => s.isActive).length;
  const openOrders = stores.reduce((sum, s) => sum + (s.openOrderCount ?? 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#0f172a]">Stores</h1>
          <p className="text-sm text-[#64748b]">
            Branches that fulfil website orders. Each store&apos;s address is registered as a Shiprocket pickup
            automatically. New orders go to the default store; reassign from the order page.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#0f172a] px-4 text-sm font-semibold text-white hover:bg-[#1e293b]"
        >
          <Plus className="h-4 w-4" />
          Add store
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Stores" value={stores.length} icon={Store} iconBg="bg-blue-50" iconColor="text-blue-600" />
        <StatCard label="Active" value={activeCount} icon={Store} iconBg="bg-green-50" iconColor="text-green-600" />
        <StatCard
          label="Open orders"
          value={openOrders}
          subtext="placed, confirmed, ready to ship"
          icon={Store}
          iconBg="bg-amber-50"
          iconColor="text-amber-600"
        />
      </div>

      <AdminTableCard>
        <AdminTable>
          <AdminTableHead>
            <AdminTh>Store</AdminTh>
            <AdminTh>Shiprocket pickup</AdminTh>
            <AdminTh>Location</AdminTh>
            <AdminTh>Managers</AdminTh>
            <AdminTh>Open orders</AdminTh>
            <AdminTh>Status</AdminTh>
            <AdminTh>Actions</AdminTh>
          </AdminTableHead>
          <tbody className="divide-y divide-[#e2e8f0]">
            {isLoading ? (
              <AdminTableSkeleton rows={3} cols={7} />
            ) : stores.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-5 py-12 text-center text-[#94a3b8]">
                  No stores yet
                </td>
              </tr>
            ) : (
              stores.map((store) => (
                <tr key={store.id} className="hover:bg-[#f8fafc]">
                  <AdminTd>
                    <p className="font-medium text-[#0f172a]">{store.name}</p>
                    <p className="font-mono text-xs text-[#64748b]">{store.code}</p>
                  </AdminTd>
                  <AdminTd className="max-w-[14rem] text-sm">
                    <p className="font-medium text-[#0f172a]">{store.shiprocketPickupLocation}</p>
                    {store.shiprocketSyncError ? (
                      <p className="mt-0.5 text-xs text-red-600" title={store.shiprocketSyncError}>
                        Not registered: {store.shiprocketSyncError}
                      </p>
                    ) : store.shiprocketSyncedAt ? (
                      <p className="mt-0.5 text-xs text-green-600">Registered in Shiprocket</p>
                    ) : (
                      <p className="mt-0.5 text-xs text-[#94a3b8]">Not synced yet</p>
                    )}
                  </AdminTd>
                  <AdminTd className="text-sm">
                    {store.city}, {store.state} · {store.pincode}
                  </AdminTd>
                  <AdminTd>{store.managerCount ?? 0}</AdminTd>
                  <AdminTd>{store.openOrderCount ?? 0}</AdminTd>
                  <AdminTd>
                    <div className="flex flex-wrap gap-1.5">
                      {store.isDefault && <StatusBadge variant="neutral">Default</StatusBadge>}
                      <StatusBadge variant={store.isActive ? 'active' : 'inactive'}>
                        {store.isActive ? 'Active' : 'Inactive'}
                      </StatusBadge>
                    </div>
                  </AdminTd>
                  <AdminTd>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        className={actionClass}
                        onClick={() => {
                          setEditing(store);
                          setFormOpen(true);
                        }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className={actionClass}
                        disabled={syncPickup.isPending}
                        onClick={() => syncPickup.mutate(store.id)}
                      >
                        {syncPickup.isPending && syncPickup.variables === store.id ? 'Syncing...' : 'Sync Shiprocket'}
                      </button>
                      <button type="button" className={actionClass} onClick={() => setManaging(store)}>
                        Managers
                      </button>
                      {!store.isDefault && store.isActive && (
                        <button
                          type="button"
                          className={actionClass}
                          disabled={setDefault.isPending}
                          onClick={() => setDefault.mutate(store.id)}
                        >
                          Make default
                        </button>
                      )}
                      {!store.isDefault && (
                        <button
                          type="button"
                          className={actionClass}
                          disabled={toggleActive.isPending}
                          onClick={() => toggleActive.mutate(store)}
                        >
                          {store.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                      )}
                      {!store.isDefault && (
                        <button
                          type="button"
                          className="h-8 rounded-md border border-red-200 px-2.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                          disabled={remove.isPending}
                          onClick={() => {
                            if (window.confirm(`Delete ${store.name}? Its managers lose access.`)) {
                              remove.mutate(store.id);
                            }
                          }}
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </AdminTd>
                </tr>
              ))
            )}
          </tbody>
        </AdminTable>
      </AdminTableCard>

      <StoreFormDialog open={formOpen} onOpenChange={setFormOpen} store={editing} />
      <StoreManagersDialog store={managing} onOpenChange={(open) => !open && setManaging(null)} />
    </div>
  );
}
