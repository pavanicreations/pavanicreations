'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { getApiErrorMessage } from '@/lib/api-error';
import { adminStoreService } from '@/services/admin.service';
import type { ShiprocketPickupLocation, StoreBranch } from '@/types';

const inputClass =
  'h-10 w-full rounded-lg border border-[#e2e8f0] bg-white px-3 text-sm text-[#0f172a] placeholder:text-[#94a3b8] focus:border-[#0f172a] focus:outline-none';

type FormState = {
  name: string;
  code: string;
  shiprocketPickupLocation: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  email: string;
  latitude: string;
  longitude: string;
};

const EMPTY: FormState = {
  name: '',
  code: '',
  shiprocketPickupLocation: '',
  addressLine1: '',
  addressLine2: '',
  city: '',
  state: '',
  pincode: '',
  phone: '',
  email: '',
  latitude: '',
  longitude: '',
};

function toForm(store: StoreBranch): FormState {
  return {
    name: store.name,
    code: store.code,
    shiprocketPickupLocation: store.shiprocketPickupLocation,
    addressLine1: store.addressLine1,
    addressLine2: store.addressLine2 ?? '',
    city: store.city,
    state: store.state,
    pincode: store.pincode,
    phone: store.phone ?? '',
    email: store.email ?? '',
    latitude: store.latitude != null ? String(store.latitude) : '',
    longitude: store.longitude != null ? String(store.longitude) : '',
  };
}

function fillFromPickup(form: FormState, pickup: ShiprocketPickupLocation): FormState {
  return {
    ...form,
    name: form.name || pickup.name,
    shiprocketPickupLocation: pickup.pickupLocation,
    addressLine1: pickup.address,
    addressLine2: pickup.address2,
    city: pickup.city,
    state: pickup.state,
    pincode: pickup.pinCode,
    phone: pickup.phone,
    email: pickup.email || form.email,
    latitude: pickup.latitude != null ? String(pickup.latitude) : form.latitude,
    longitude: pickup.longitude != null ? String(pickup.longitude) : form.longitude,
  };
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  required,
  className,
  inputMode,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  className?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
}) {
  return (
    <label className={className}>
      <span className="mb-1.5 block text-xs font-medium text-[#64748b]">
        {label}
        {required ? ' *' : ''}
      </span>
      <input
        value={value}
        placeholder={placeholder}
        inputMode={inputMode}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass}
      />
    </label>
  );
}

export function StoreFormDialog({
  open,
  onOpenChange,
  store,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  store: StoreBranch | null;
}) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>(EMPTY);
  const isEdit = Boolean(store);

  useEffect(() => {
    if (open) setForm(store ? toForm(store) : EMPTY);
  }, [open, store]);

  const set = (key: keyof FormState) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  const pickups = useQuery({
    queryKey: ['admin-stores', 'shiprocket-pickups'],
    queryFn: () => adminStoreService.shiprocketPickups(),
    enabled: open,
    staleTime: 60 * 1000,
    retry: false,
  });

  const linkPickup = (nickname: string) => {
    if (!nickname) {
      setForm((f) => ({ ...f, shiprocketPickupLocation: '' }));
      return;
    }
    const pickup = pickups.data?.find((p) => p.pickupLocation === nickname);
    if (!pickup) return;
    setForm((f) => fillFromPickup(f, pickup));
  };

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        ...form,
        shiprocketPickupLocation: form.shiprocketPickupLocation || undefined,
        addressLine2: form.addressLine2 || null,
        phone: form.phone || null,
        email: form.email || null,
        latitude: form.latitude || null,
        longitude: form.longitude || null,
      };
      return store ? adminStoreService.update(store.id, payload) : adminStoreService.create(payload);
    },
    onSuccess: (saved) => {
      if (saved.shiprocketSyncError) {
        toast.warning(`Saved, but Shiprocket pickup not registered: ${saved.shiprocketSyncError}`);
      } else {
        toast.success(
          `${isEdit ? 'Store updated' : 'Store created'} · Shiprocket pickup "${saved.shiprocketPickupLocation}" ready`,
        );
      }
      void queryClient.invalidateQueries({ queryKey: ['admin-stores'] });
      onOpenChange(false);
    },
    onError: (error) => toast.error(getApiErrorMessage(error, 'Failed to save store')),
  });

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(form.pincode.trim())) {
      toast.error('Pincode must be 6 digits');
      return;
    }
    if (form.phone.replace(/\D/g, '').length < 10) {
      toast.error('Enter a 10-digit phone — Shiprocket needs it for the pickup');
      return;
    }
    if (form.addressLine1.trim().length < 10) {
      toast.error('Address line 1 needs at least 10 characters (house / flat no. and street)');
      return;
    }
    save.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit store' : 'Add store'}</DialogTitle>
          <DialogDescription>
            Saving registers this address as a Shiprocket pickup automatically — no need to open the
            Shiprocket dashboard.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
          <Field label="Store name" value={form.name} onChange={set('name')} placeholder="Hyderabad Branch" required />
          <Field label="Code" value={form.code} onChange={set('code')} placeholder="HYD" required />
          <label className="sm:col-span-2">
            <span className="mb-1.5 block text-xs font-medium text-[#64748b]">Shiprocket pickup</span>
            <select
              value={
                pickups.data?.some((p) => p.pickupLocation === form.shiprocketPickupLocation)
                  ? form.shiprocketPickupLocation
                  : ''
              }
              onChange={(e) => linkPickup(e.target.value)}
              className={inputClass}
            >
              <option value="">
                {isEdit && form.shiprocketPickupLocation
                  ? `Keep "${form.shiprocketPickupLocation}" (re-registers if the address changes)`
                  : 'Create a new pickup from this address'}
              </option>
              {pickups.data?.map((p) => (
                <option key={p.id || p.pickupLocation} value={p.pickupLocation}>
                  Use existing: {p.pickupLocation} — {p.city} {p.pinCode}
                  {p.phoneVerified ? '' : ' (phone not verified)'}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs text-[#94a3b8]">
              {pickups.isError
                ? 'Could not load Shiprocket pickups — check Shiprocket credentials.'
                : 'Choosing an existing pickup fills the address below from Shiprocket.'}
            </span>
          </label>
          <Field className="sm:col-span-2" label="Address line 1" value={form.addressLine1} onChange={set('addressLine1')} required />
          <Field className="sm:col-span-2" label="Address line 2" value={form.addressLine2} onChange={set('addressLine2')} />
          <Field label="City" value={form.city} onChange={set('city')} required />
          <Field label="State" value={form.state} onChange={set('state')} required />
          <Field label="Pincode" value={form.pincode} onChange={set('pincode')} inputMode="numeric" required />
          <Field label="Phone (10 digits)" value={form.phone} onChange={set('phone')} inputMode="tel" required />
          <Field className="sm:col-span-2" label="Email" value={form.email} onChange={set('email')} required />
          <Field label="Latitude (quick delivery)" value={form.latitude} onChange={set('latitude')} inputMode="decimal" />
          <Field label="Longitude (quick delivery)" value={form.longitude} onChange={set('longitude')} inputMode="decimal" />
          <div className="flex justify-end gap-2 sm:col-span-2">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="h-10 rounded-lg border border-[#e2e8f0] px-4 text-sm font-medium text-[#475569] hover:bg-[#f8fafc]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={save.isPending}
              className="h-10 rounded-lg bg-[#0f172a] px-4 text-sm font-semibold text-white hover:bg-[#1e293b] disabled:opacity-60"
            >
              {save.isPending ? 'Saving...' : isEdit ? 'Save changes' : 'Create store'}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
