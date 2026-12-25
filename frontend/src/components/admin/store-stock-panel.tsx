'use client';

import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { adminStoreService } from '@/services/admin.service';
import { getApiErrorMessage } from '@/lib/api-error';
import { refreshStorefrontAfterProductChange } from '@/lib/refresh-storefront';
import { useAdminPagination } from '@/lib/use-admin-pagination';
import { useResetPageOnFilterChange } from '@/lib/use-reset-page-on-filter-change';
import { useAdminSearchParam } from '@/lib/use-admin-list-filters';
import { StatusBadge } from '@/components/admin/status-badge';
import { AdminTableSkeleton } from '@/components/admin/loading-skeletons';
import { AdminPagination } from '@/components/admin/admin-pagination';
import {
  DataTableToolbar,
  AdminTable,
  AdminTableCard,
  AdminTableHead,
  AdminTh,
  AdminTd,
} from '@/components/admin/data-table';

/** Stock on hand at one store. `storeId` null = the manager's own store (server decides). */
export function StoreStockPanel({ storeId, storeName }: { storeId: string | null; storeName?: string }) {
  const queryClient = useQueryClient();
  const { search, debouncedSearch, onSearchChange } = useAdminSearchParam();
  const { page, setPage, pageSize, setPageSize, resetPage } = useAdminPagination();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editQty, setEditQty] = useState('');

  useResetPageOnFilterChange(resetPage, debouncedSearch, storeId);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-store-stock', storeId, debouncedSearch, page, pageSize],
    queryFn: ({ signal }) =>
      adminStoreService.stock(
        {
          page: String(page),
          limit: String(pageSize),
          ...(storeId && { storeId }),
          ...(debouncedSearch && { search: debouncedSearch }),
        },
        signal,
      ),
    placeholderData: keepPreviousData,
  });

  const items = data?.data ?? [];
  const meta = data?.meta;

  const save = useMutation({
    mutationFn: (v: { productColorId: string; quantity: number }) =>
      adminStoreService.setStock({ ...v, ...(storeId && { storeId }) }),
    onSuccess: () => {
      toast.success('Stock updated');
      setEditingId(null);
      void queryClient.invalidateQueries({ queryKey: ['admin-store-stock'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-inventory'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      void refreshStorefrontAfterProductChange();
    },
    onError: (error) => toast.error(getApiErrorMessage(error, 'Failed to update stock')),
  });

  const saveEdit = () => {
    const quantity = parseInt(editQty, 10);
    if (editingId && !Number.isNaN(quantity) && quantity >= 0) {
      save.mutate({ productColorId: editingId, quantity });
    }
  };

  return (
    <AdminTableCard>
      <div className="space-y-2 border-b border-[#e2e8f0] p-5">
        {storeName && (
          <p className="text-sm text-[#64748b]">
            Stock on hand at <span className="font-semibold text-[#0f172a]">{storeName}</span>. Changing it
            changes what the website can sell.
          </p>
        )}
        <DataTableToolbar
          searchPlaceholder="Search by product or SKU..."
          searchValue={search}
          onSearchChange={onSearchChange}
        />
      </div>
      <AdminTable>
        <AdminTableHead>
          <AdminTh>Product</AdminTh>
          <AdminTh>SKU</AdminTh>
          <AdminTh>Color</AdminTh>
          <AdminTh>In this store</AdminTh>
          <AdminTh>All stores</AdminTh>
          <AdminTh>Status</AdminTh>
        </AdminTableHead>
        <tbody className="divide-y divide-[#e2e8f0]">
          {isLoading ? (
            <AdminTableSkeleton rows={8} cols={6} />
          ) : items.length === 0 ? (
            <tr>
              <td colSpan={6} className="px-5 py-12 text-center text-[#94a3b8]">
                No products found
              </td>
            </tr>
          ) : (
            items.map((item) => {
              const isEditing = editingId === item.productColorId;
              return (
                <tr key={item.productColorId} className="hover:bg-[#f8fafc]">
                  <AdminTd>
                    <p className="font-medium text-[#0f172a]">{item.productName}</p>
                    {item.categoryName && <p className="text-xs text-[#64748b]">{item.categoryName}</p>}
                  </AdminTd>
                  <AdminTd className="font-mono text-xs text-[#64748b]">{item.sku}</AdminTd>
                  <AdminTd>
                    <span className="inline-flex items-center gap-1.5">
                      {item.hexCode && (
                        <span
                          className="h-3 w-3 rounded-full border border-[#e2e8f0]"
                          style={{ backgroundColor: item.hexCode }}
                        />
                      )}
                      {item.colorName}
                    </span>
                  </AdminTd>
                  <AdminTd>
                    {isEditing ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={editQty}
                          onChange={(e) => setEditQty(e.target.value.replace(/[^0-9]/g, ''))}
                          className="w-16 rounded border border-[#e2e8f0] px-2 py-1 text-center text-sm focus:border-[#0f172a] focus:outline-none"
                          autoFocus
                          onFocus={(e) => e.target.select()}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') saveEdit();
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                        />
                        <button
                          type="button"
                          onClick={saveEdit}
                          disabled={save.isPending}
                          className="rounded-md bg-[#0f172a] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#1e293b]"
                        >
                          {save.isPending ? '...' : 'Update'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="text-xs text-[#64748b] hover:text-[#0f172a]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-[#0f172a]">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(item.productColorId);
                            setEditQty(String(item.quantity));
                          }}
                          className="rounded p-0.5 text-[#94a3b8] hover:bg-[#f1f5f9] hover:text-[#0f172a]"
                          title="Edit stock"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </AdminTd>
                  <AdminTd className="text-[#64748b]">{item.websiteTotal}</AdminTd>
                  <AdminTd>
                    <StatusBadge variant={item.quantity > 0 ? 'active' : 'danger'}>
                      {item.quantity > 0 ? 'In stock' : 'None here'}
                    </StatusBadge>
                  </AdminTd>
                </tr>
              );
            })
          )}
        </tbody>
      </AdminTable>
      {meta && <AdminPagination meta={meta} onPageChange={setPage} onPageSizeChange={setPageSize} />}
    </AdminTableCard>
  );
}
