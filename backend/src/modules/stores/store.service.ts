import bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { prisma } from '@/config/database';
import { env } from '@/config/env';
import { ApiError } from '@/shared/api-response';
import { logger } from '@/utils/logger';
import { invalidateCache, withCache } from '@/utils/memory-cache';
import { STORE_MANAGER_ROLE } from '@/shared/admin-roles';
import { shiprocketService, type ShiprocketPickupLocation } from '@/integrations/shiprocket.service';
import type { CreateStoreInput, UpdateStoreInput } from './store.schema';
import { storeStockService } from './store-stock.service';

/** Orders that already have a live Shiprocket booking must stay at their pickup store. */
const REASSIGNABLE_STATUSES = new Set(['PLACED', 'PAYMENT_PENDING', 'CONFIRMED', 'RTO']);

const STORE_CACHE_KEY = 'stores:';
const STORE_CACHE_TTL_MS = 60 * 1000;

export interface StorePickup {
  storeId: string | null;
  storeName: string;
  location: string;
  pincode: string;
  addressLine1: string;
  city: string;
  state: string;
  latitude: number | null;
  longitude: number | null;
}

const managerSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  lastLoginAt: true,
  createdAt: true,
} satisfies Prisma.AdminSelect;

function toNumberOrNull(value: Prisma.Decimal | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function envPickup(): StorePickup {
  return {
    storeId: null,
    storeName: 'Primary',
    location: env.SHIPROCKET_PICKUP_LOCATION || 'Primary',
    pincode: env.SHIPROCKET_PICKUP_PINCODE || '500035',
    addressLine1: env.SHIPROCKET_PICKUP_LOCATION || 'Pavani Creations',
    city: 'Hyderabad',
    state: 'Telangana',
    latitude: null,
    longitude: null,
  };
}

function invalidateStoreCaches(): void {
  invalidateCache(STORE_CACHE_KEY);
}

/** Shiprocket caps pickup nicknames at 36 characters. */
const PICKUP_NICKNAME_MAX = 36;

/** Fields that live on the Shiprocket pickup record; changing any of them needs a re-register. */
const PICKUP_FIELDS = [
  'addressLine1',
  'addressLine2',
  'city',
  'state',
  'pincode',
  'phone',
  'email',
  'latitude',
  'longitude',
] as const;

/** Deleted stores give up their unique code so it can be reused. */
function releasedCode(code: string, id: string): string {
  return `${code}~DEL-${id.slice(0, 8)}`;
}

function defaultPickupNickname(code: string): string {
  return `Pavani-${code}`.slice(0, PICKUP_NICKNAME_MAX);
}

function normalizeText(value: string | null | undefined): string {
  return (value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function phoneDigits10(value: string | null | undefined): string {
  return (value ?? '').replace(/\D/g, '').slice(-10);
}

function pickupMatchesStore(
  pickup: ShiprocketPickupLocation,
  store: { addressLine1: string; pincode: string; phone: string | null },
): boolean {
  return (
    pickup.pinCode === store.pincode &&
    normalizeText(pickup.address) === normalizeText(store.addressLine1) &&
    phoneDigits10(pickup.phone) === phoneDigits10(store.phone)
  );
}

function nextPickupNickname(current: string, taken: Set<string>): string {
  const base = current.replace(/-\d+$/, '').slice(0, PICKUP_NICKNAME_MAX - 4);
  for (let n = 2; n < 1000; n++) {
    const candidate = `${base}-${n}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
  return `${base}-${Date.now() % 1000}`;
}

export class StoreService {
  /** Creates the first store from the legacy .env pickup and backfills unassigned orders. */
  async ensureDefaultStore(): Promise<void> {
    const count = await prisma.store.count({ where: { deletedAt: null } });
    let defaultStore = await prisma.store.findFirst({
      where: { deletedAt: null, isDefault: true },
    });

    if (count === 0) {
      defaultStore = await prisma.store.create({
        data: {
          name: 'Main Store',
          code: 'MAIN',
          shiprocketPickupLocation: env.SHIPROCKET_PICKUP_LOCATION || 'Primary',
          addressLine1: 'Pavani Creations',
          city: 'Hyderabad',
          state: 'Telangana',
          pincode: env.SHIPROCKET_PICKUP_PINCODE || '500035',
          isDefault: true,
        },
      });
      logger.info('Created default store from Shiprocket pickup env', { code: defaultStore.code });
    } else if (!defaultStore) {
      const first = await prisma.store.findFirst({
        where: { deletedAt: null },
        orderBy: { createdAt: 'asc' },
      });
      if (first) {
        defaultStore = await prisma.store.update({
          where: { id: first.id },
          data: { isDefault: true, isActive: true },
        });
      }
    }

    if (defaultStore) {
      const { count: backfilled } = await prisma.order.updateMany({
        // Unconfirmed orders stay open so any store with stock can take them.
        where: { storeId: null, status: { notIn: ['PLACED', 'PAYMENT_PENDING'] } },
        data: { storeId: defaultStore.id },
      });
      if (backfilled > 0) {
        logger.info('Assigned legacy orders to default store', {
          store: defaultStore.code,
          orders: backfilled,
        });
      }
    }

    invalidateStoreCaches();
  }

  async getDefaultStoreId(): Promise<string | null> {
    return withCache(`${STORE_CACHE_KEY}default-id`, STORE_CACHE_TTL_MS, async () => {
      const store = await prisma.store.findFirst({
        where: { deletedAt: null, isDefault: true },
        select: { id: true },
      });
      return store?.id ?? null;
    });
  }

  /** Pickup details for Shiprocket: the order's store, else the default store, else .env. */
  async resolvePickup(storeId?: string | null): Promise<StorePickup> {
    const id = storeId || (await this.getDefaultStoreId());
    if (!id) return envPickup();

    return withCache(`${STORE_CACHE_KEY}pickup:${id}`, STORE_CACHE_TTL_MS, async () => {
      const store = await prisma.store.findFirst({ where: { id, deletedAt: null } });
      if (!store) return envPickup();
      return {
        storeId: store.id,
        storeName: store.name,
        location: store.shiprocketPickupLocation,
        pincode: store.pincode,
        addressLine1: [store.addressLine1, store.addressLine2].filter(Boolean).join(', '),
        city: store.city,
        state: store.state,
        latitude: toNumberOrNull(store.latitude),
        longitude: toNumberOrNull(store.longitude),
      };
    });
  }

  async list(options: { storeId?: string | null; includeInactive?: boolean } = {}) {
    const where: Prisma.StoreWhereInput = { deletedAt: null };
    if (options.storeId) where.id = options.storeId;
    if (!options.includeInactive) where.isActive = true;

    const stores = await prisma.store.findMany({
      where,
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
      include: {
        _count: {
          select: {
            admins: { where: { deletedAt: null, role: STORE_MANAGER_ROLE } },
            orders: {
              where: { deletedAt: null, status: { in: ['PLACED', 'CONFIRMED', 'READY_TO_SHIP'] } },
            },
          },
        },
      },
    });

    return stores.map(({ _count, ...store }) => ({
      ...store,
      latitude: toNumberOrNull(store.latitude),
      longitude: toNumberOrNull(store.longitude),
      managerCount: _count.admins,
      openOrderCount: _count.orders,
    }));
  }

  async findById(id: string) {
    const store = await prisma.store.findFirst({
      where: { id, deletedAt: null },
      include: {
        admins: {
          where: { deletedAt: null, role: STORE_MANAGER_ROLE },
          select: managerSelect,
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!store) throw new ApiError(404, 'Store not found');
    const { admins, ...rest } = store;
    return {
      ...rest,
      latitude: toNumberOrNull(rest.latitude),
      longitude: toNumberOrNull(rest.longitude),
      managers: admins,
    };
  }

  private async assertCodeAvailable(code: string, excludeId?: string) {
    const existing = await prisma.store.findFirst({
      where: { code, ...(excludeId ? { NOT: { id: excludeId } } : {}) },
      select: { id: true, deletedAt: true },
    });
    if (!existing) return;
    if (existing.deletedAt) {
      await prisma.store.update({ where: { id: existing.id }, data: { code: releasedCode(code, existing.id) } });
      return;
    }
    throw new ApiError(409, `Store code "${code}" is already used`);
  }

  async create(data: CreateStoreInput) {
    await this.assertCodeAvailable(data.code);
    const hasDefault = await this.getDefaultStoreId();
    const store = await prisma.store.create({
      data: {
        ...data,
        shiprocketPickupLocation: data.shiprocketPickupLocation || defaultPickupNickname(data.code),
        isActive: data.isActive ?? true,
        isDefault: !hasDefault,
      },
    });
    invalidateStoreCaches();
    await this.trySyncShiprocketPickup(store.id);
    return this.findById(store.id);
  }

  async update(id: string, data: UpdateStoreInput) {
    const store = await prisma.store.findFirst({ where: { id, deletedAt: null } });
    if (!store) throw new ApiError(404, 'Store not found');
    if (data.code && data.code !== store.code) await this.assertCodeAvailable(data.code, id);
    if (data.isActive === false && store.isDefault) {
      throw new ApiError(400, 'The default store cannot be deactivated. Make another store default first.');
    }

    await prisma.store.update({ where: { id }, data });
    invalidateStoreCaches();

    const pickupChanged =
      (data.shiprocketPickupLocation !== undefined &&
        data.shiprocketPickupLocation !== store.shiprocketPickupLocation) ||
      PICKUP_FIELDS.some((key) => {
        if (data[key] === undefined) return false;
        const before = store[key];
        return String(data[key] ?? '') !== String(before ?? '');
      });
    if (pickupChanged || !store.shiprocketSyncedAt) {
      await this.trySyncShiprocketPickup(id);
    }
    return this.findById(id);
  }

  listShiprocketPickups() {
    return shiprocketService.listPickupLocations();
  }

  /**
   * Registers the store address as a Shiprocket pickup (or links an identical existing one).
   * Shiprocket can't edit a pickup via API, so a changed address gets a new nickname like `Pavani-HYD-2`.
   */
  async syncShiprocketPickup(id: string) {
    const store = await prisma.store.findFirst({ where: { id, deletedAt: null } });
    if (!store) throw new ApiError(404, 'Store not found');

    try {
      const phone = phoneDigits10(store.phone);
      if (phone.length !== 10) {
        throw new ApiError(400, 'Add a 10-digit store phone number to register the pickup with Shiprocket');
      }
      const email = store.email || env.SHIPROCKET_EMAIL;
      if (!email) {
        throw new ApiError(400, 'Add a store email to register the pickup with Shiprocket');
      }
      if (store.addressLine1.trim().length < 10) {
        throw new ApiError(400, 'Shiprocket needs address line 1 of at least 10 characters (house / flat no. and street)');
      }

      const existingPickups = await shiprocketService.listPickupLocations();
      const nickname = store.shiprocketPickupLocation;
      const sameName = existingPickups.find(
        (p) => p.pickupLocation.toLowerCase() === nickname.toLowerCase(),
      );

      let pickupLocation = nickname;
      let pickupId: number | null = null;

      if (sameName && pickupMatchesStore(sameName, store)) {
        pickupLocation = sameName.pickupLocation;
        pickupId = sameName.id || null;
      } else {
        if (sameName) {
          const taken = new Set(existingPickups.map((p) => p.pickupLocation.toLowerCase()));
          pickupLocation = nextPickupNickname(nickname, taken);
        }
        const result = await shiprocketService.addPickupLocation({
          pickupLocation,
          name: store.name,
          email,
          phone,
          address: store.addressLine1,
          address2: store.addressLine2 ?? undefined,
          city: store.city,
          state: store.state,
          country: store.country,
          pinCode: store.pincode,
          latitude: toNumberOrNull(store.latitude),
          longitude: toNumberOrNull(store.longitude),
        });
        pickupId = result.pickupId;
      }

      await prisma.store.update({
        where: { id },
        data: {
          shiprocketPickupLocation: pickupLocation,
          shiprocketPickupId: pickupId,
          shiprocketSyncedAt: new Date(),
          shiprocketSyncError: null,
        },
      });
      invalidateStoreCaches();
      return this.findById(id);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Shiprocket pickup sync failed';
      await prisma.store.update({ where: { id }, data: { shiprocketSyncError: message } });
      invalidateStoreCaches();
      throw error;
    }
  }

  /** Save flows keep the store even if Shiprocket rejects it; the error is shown on the store. */
  private async trySyncShiprocketPickup(id: string): Promise<void> {
    try {
      await this.syncShiprocketPickup(id);
    } catch (error) {
      logger.warn('Store saved but Shiprocket pickup sync failed', {
        storeId: id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  async setDefault(id: string) {
    const store = await prisma.store.findFirst({ where: { id, deletedAt: null } });
    if (!store) throw new ApiError(404, 'Store not found');

    const previousDefaultId = await this.getDefaultStoreId();
    await prisma.$transaction(async (tx) => {
      await storeStockService.handleDefaultChange(tx, previousDefaultId, id);
      await tx.store.updateMany({ where: { isDefault: true }, data: { isDefault: false } });
      await tx.store.update({ where: { id }, data: { isDefault: true, isActive: true } });
    });
    invalidateStoreCaches();
    return this.findById(id);
  }

  async remove(id: string) {
    const store = await prisma.store.findFirst({ where: { id, deletedAt: null } });
    if (!store) throw new ApiError(404, 'Store not found');
    if (store.isDefault) {
      throw new ApiError(400, 'The default store cannot be deleted. Make another store default first.');
    }

    const openOrders = await prisma.order.count({
      where: {
        storeId: id,
        deletedAt: null,
        status: { in: ['PLACED', 'PAYMENT_PENDING', 'CONFIRMED', 'READY_TO_SHIP', 'SHIPPED', 'IN_TRANSIT'] },
      },
    });
    if (openOrders > 0) {
      throw new ApiError(
        400,
        `This store still has ${openOrders} open order(s). Reassign or complete them before deleting.`,
      );
    }

    await prisma.$transaction(async (tx) => {
      await storeStockService.removeStoreStock(tx, id);
      await tx.admin.updateMany({
        where: { storeId: id, role: STORE_MANAGER_ROLE },
        data: { isActive: false, deletedAt: new Date() },
      });
      await tx.store.update({
        where: { id },
        data: { isActive: false, deletedAt: new Date(), code: releasedCode(store.code, id) },
      });
    });
    invalidateStoreCaches();
    invalidateCache('product:');
    invalidateCache('products:');
    invalidateCache('storefront:');
    return { id };
  }

  async createManager(storeId: string, data: { name: string; email: string; password: string }) {
    const store = await prisma.store.findFirst({ where: { id: storeId, deletedAt: null } });
    if (!store) throw new ApiError(404, 'Store not found');

    const existing = await prisma.admin.findUnique({ where: { email: data.email } });
    if (existing && !existing.deletedAt) {
      throw new ApiError(409, 'An admin account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(data.password, 12);
    const payload = {
      name: data.name,
      passwordHash,
      role: STORE_MANAGER_ROLE,
      storeId,
      isActive: true,
      deletedAt: null,
    };

    const manager = existing
      ? await prisma.admin.update({ where: { id: existing.id }, data: payload, select: managerSelect })
      : await prisma.admin.create({ data: { ...payload, email: data.email }, select: managerSelect });
    return manager;
  }

  async updateManager(
    storeId: string,
    managerId: string,
    data: { name?: string; password?: string; isActive?: boolean },
  ) {
    const manager = await prisma.admin.findFirst({
      where: { id: managerId, storeId, role: STORE_MANAGER_ROLE, deletedAt: null },
    });
    if (!manager) throw new ApiError(404, 'Store manager not found');

    return prisma.admin.update({
      where: { id: managerId },
      data: {
        ...(data.name ? { name: data.name } : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
        ...(data.password ? { passwordHash: await bcrypt.hash(data.password, 12) } : {}),
      },
      select: managerSelect,
    });
  }

  async removeManager(storeId: string, managerId: string) {
    const manager = await prisma.admin.findFirst({
      where: { id: managerId, storeId, role: STORE_MANAGER_ROLE, deletedAt: null },
    });
    if (!manager) throw new ApiError(404, 'Store manager not found');

    await prisma.admin.update({
      where: { id: managerId },
      data: { isActive: false, deletedAt: new Date() },
    });
    return { id: managerId };
  }

  async assignOrder(orderId: string, storeId: string) {
    const [order, store] = await Promise.all([
      prisma.order.findFirst({
        where: { id: orderId, deletedAt: null },
        select: {
          id: true,
          status: true,
          storeId: true,
          items: { select: { productColorId: true, quantity: true } },
          shipping: { select: { shiprocketOrderId: true, awbCode: true } },
        },
      }),
      prisma.store.findFirst({ where: { id: storeId, deletedAt: null, isActive: true } }),
    ]);
    if (!order) throw new ApiError(404, 'Order not found');
    if (!store) throw new ApiError(404, 'Store not found or inactive');
    if (order.storeId === storeId) return { orderId, storeId, storeName: store.name };

    const hasLiveBooking =
      order.status !== 'RTO' && Boolean(order.shipping?.shiprocketOrderId || order.shipping?.awbCode);
    if (!REASSIGNABLE_STATUSES.has(order.status) || hasLiveBooking) {
      throw new ApiError(
        400,
        'This order already has a shipment booked. Cancel the shipment before moving it to another store.',
      );
    }

    await prisma.$transaction(async (tx) => {
      // Confirmed orders already took stock from their store, so the stock moves with them.
      if (order.status === 'CONFIRMED' && order.storeId) {
        await storeStockService.transfer(tx, order.storeId, storeId, order.items);
      }
      await tx.order.update({ where: { id: orderId }, data: { storeId } });
    });
    return { orderId, storeId, storeName: store.name };
  }

  /** Throws 403 unless every order belongs to the store or is open for it to take. */
  async assertOrdersInStore(orderIds: string[], storeId: string): Promise<void> {
    const unique = [...new Set(orderIds.filter(Boolean))];
    if (unique.length === 0) return;
    const owned = await prisma.order.findMany({
      where: { id: { in: unique }, storeId, deletedAt: null },
      select: { id: true },
    });
    if (owned.length === unique.length) return;

    const ownedIds = new Set(owned.map((o) => o.id));
    const claimable = new Set(await storeStockService.claimableOrderIds(storeId));
    if (unique.every((id) => ownedIds.has(id) || claimable.has(id))) return;
    throw new ApiError(403, 'You can only manage orders assigned to your store');
  }

  /** Stores that have stock for every item of an order (for the admin order page). */
  async storesWithStockForOrder(orderId: string) {
    const order = await prisma.order.findFirst({
      where: { id: orderId, deletedAt: null },
      select: { items: { select: { productColorId: true, quantity: true } } },
    });
    if (!order) throw new ApiError(404, 'Order not found');
    return storeStockService.storesWithStock(order.items);
  }
}

export const storeService = new StoreService();
