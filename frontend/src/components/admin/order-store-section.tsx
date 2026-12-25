'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AdminDetailSection } from '@/components/admin/admin-detail';
import { getApiErrorMessage } from '@/lib/api-error';
import { refreshAdminOrderLists } from '@/lib/refresh-admin-order-lists';
import { useAdminMe, useVisibleStores } from '@/lib/use-admin-me';
import { adminStoreService } from '@/services/admin.service';
import type { Order } from '@/types';

/** Mirrors the backend rule: a store can change only before a live Shiprocket booking exists. */
const REASSIGNABLE_STATUSES = new Set(['PLACED', 'PAYMENT_PENDING', 'CONFIRMED', 'RTO']);

export function OrderStoreSection({ order }: { order: Order }) {
  const queryClient = useQueryClient();
  const { isStoreManager } = useAdminMe();
  const { data: stores = [] } = useVisibleStores();
  const [storeId, setStoreId] = useState(order.storeId ?? '');
  const isOpen = !order.storeId;

  useEffect(() => {
    setStoreId(order.storeId ?? '');
  }, [order.storeId]);

  const { data: storesWithStock } = useQuery({
    queryKey: ['admin-stores', 'for-order', order.id, order.status],
    queryFn: () => adminStoreService.storesWithStockForOrder(order.id),
    enabled: !isStoreManager && REASSIGNABLE_STATUSES.has(order.status),
  });
  const stockIds = new Set(storesWithStock?.map((s) => s.id));

  const hasLiveBooking = Boolean(order.shipping?.awbCode || order.shipping?.shiprocketOrderId);
  const canReassign =
    !isStoreManager && REASSIGNABLE_STATUSES.has(order.status) && (order.status === 'RTO' || !hasLiveBooking);

  const assign = useMutation({
    mutationFn: () => adminStoreService.assignOrder(order.id, storeId),
    onSuccess: (result) => {
      toast.success(`Order moved to ${result.storeName}`);
      void queryClient.invalidateQueries({ queryKey: ['admin-order', order.id] });
      void queryClient.invalidateQueries({ queryKey: ['admin-stores'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-store-stock'] });
      void refreshAdminOrderLists(queryClient);
    },
    onError: (error) => toast.error(getApiErrorMessage(error, 'Failed to reassign order')),
  });

  if (isStoreManager) {
    return (
      <AdminDetailSection title="Fulfilling store">
        {isOpen ? (
          <p className="text-sm text-[#475569]">
            Open order — your store has the stock. Set the status to <strong>Confirmed</strong> to take it;
            the items come out of your store&apos;s stock and other stores stop seeing it.
          </p>
        ) : (
          <p className="text-sm font-medium text-[#0f172a]">{order.store?.name} (your store)</p>
        )}
      </AdminDetailSection>
    );
  }

  return (
    <AdminDetailSection title="Fulfilling store" description="Ships from this store's Shiprocket pickup">
      <div className="space-y-3">
        {isOpen ? (
          <p className="text-sm text-[#475569]">
            Not taken yet. Stores with stock see it and the first to confirm takes it.
            {storesWithStock && (
              <span className="mt-1 block text-xs text-[#64748b]">
                {storesWithStock.length > 0
                  ? `Stores with stock: ${storesWithStock.map((s) => s.name).join(', ')}`
                  : 'No single store has every item in stock.'}
              </span>
            )}
          </p>
        ) : (
          <div>
            <p className="text-sm font-medium text-[#0f172a]">{order.store?.name}</p>
            {order.store?.city && <p className="text-xs text-[#64748b]">{order.store.city}</p>}
          </div>
        )}

        {canReassign && stores.length > 1 ? (
          <>
            <select
              value={storeId}
              onChange={(e) => setStoreId(e.target.value)}
              className="h-10 w-full rounded-lg border border-[#e2e8f0] bg-white px-3 text-sm text-[#0f172a] focus:border-[#0f172a] focus:outline-none"
            >
              {isOpen && <option value="">Choose a store…</option>}
              {stores.map((store) => (
                <option key={store.id} value={store.id}>
                  {store.name}
                  {storesWithStock ? (stockIds.has(store.id) ? ' — has stock' : ' — no stock') : ''}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!storeId || storeId === order.storeId || assign.isPending}
              onClick={() => assign.mutate()}
              className="h-9 w-full rounded-lg bg-[#0f172a] px-4 text-sm font-semibold text-white hover:bg-[#1e293b] disabled:opacity-50"
            >
              {assign.isPending ? 'Moving...' : isOpen ? 'Assign to store' : 'Move to store'}
            </button>
          </>
        ) : (
          !canReassign && <p className="text-xs text-[#64748b]">Store is locked once a shipment is booked.</p>
        )}
      </div>
    </AdminDetailSection>
  );
}
