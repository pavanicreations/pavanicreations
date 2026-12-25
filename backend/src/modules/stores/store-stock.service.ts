import { Prisma } from '@prisma/client';
import { prisma } from '@/config/database';
import { ApiError } from '@/shared/api-response';
import { buildPaginationMeta } from '@/shared/api-response';
import { invalidateCache } from '@/utils/memory-cache';
import { parsePagination } from '@/utils/helpers';

type Db = Prisma.TransactionClient | typeof prisma;

export interface StockLine {
  productColorId: string;
  quantity: number;
}

function aggregate(lines: StockLine[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const line of lines) {
    map.set(line.productColorId, (map.get(line.productColorId) ?? 0) + line.quantity);
  }
  return map;
}

function invalidateStockCaches(): void {
  invalidateCache('product:');
  invalidateCache('products:');
  invalidateCache('storefront:');
  invalidateCache('category:page:');
  invalidateCache('dashboard:');
}

/**
 * Per-store stock. Non-default stores keep rows in `store_inventory`; the default store's
 * stock is the website total (`inventory.quantity`) minus all of those rows.
 */
export class StoreStockService {
  private async getDefaultStoreId(db: Db): Promise<string | null> {
    const store = await db.store.findFirst({
      where: { isDefault: true, deletedAt: null },
      select: { id: true },
    });
    return store?.id ?? null;
  }

  /** Quantity on hand per colour at one store. */
  async getQuantities(storeId: string, colorIds: string[], db: Db = prisma): Promise<Map<string, number>> {
    const result = new Map<string, number>(colorIds.map((id) => [id, 0]));
    if (colorIds.length === 0) return result;

    const defaultStoreId = await this.getDefaultStoreId(db);
    if (storeId !== defaultStoreId) {
      const rows = await db.storeInventory.findMany({
        where: { storeId, productColorId: { in: colorIds } },
        select: { productColorId: true, quantity: true },
      });
      for (const row of rows) result.set(row.productColorId, row.quantity);
      return result;
    }

    const [totals, others] = await Promise.all([
      db.inventory.findMany({
        where: { productColorId: { in: colorIds }, deletedAt: null },
        select: { productColorId: true, quantity: true },
      }),
      db.storeInventory.groupBy({
        by: ['productColorId'],
        where: { productColorId: { in: colorIds } },
        _sum: { quantity: true },
      }),
    ]);
    const otherByColor = new Map(others.map((row) => [row.productColorId, row._sum.quantity ?? 0]));
    for (const row of totals) {
      result.set(row.productColorId, Math.max(0, row.quantity - (otherByColor.get(row.productColorId) ?? 0)));
    }
    return result;
  }

  async hasStock(storeId: string, lines: StockLine[], db: Db = prisma): Promise<boolean> {
    const needed = aggregate(lines);
    const onHand = await this.getQuantities(storeId, [...needed.keys()], db);
    return [...needed].every(([colorId, qty]) => (onHand.get(colorId) ?? 0) >= qty);
  }

  /** Active stores that can fulfil every line, default store first. */
  async storesWithStock(lines: StockLine[], db: Db = prisma) {
    const stores = await db.store.findMany({
      where: { deletedAt: null, isActive: true },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
      select: { id: true, name: true, code: true, isDefault: true },
    });
    const eligible: typeof stores = [];
    for (const store of stores) {
      if (await this.hasStock(store.id, lines, db)) eligible.push(store);
    }
    return eligible;
  }

  /** Unassigned paid orders this store has enough stock to take. */
  async claimableOrderIds(storeId: string): Promise<string[]> {
    const store = await prisma.store.findFirst({
      where: { id: storeId, deletedAt: null, isActive: true },
      select: { isDefault: true },
    });
    if (!store) return [];

    const rows = store.isDefault
      ? await prisma.$queryRaw<Array<{ id: string }>>`
          SELECT o.id FROM orders o
          WHERE o.deleted_at IS NULL AND o.store_id IS NULL AND o.status = 'PLACED'
            AND NOT EXISTS (
              SELECT 1 FROM (
                SELECT product_color_id, SUM(quantity) AS q FROM order_items
                WHERE order_id = o.id GROUP BY product_color_id
              ) need
              LEFT JOIN inventory inv
                ON inv.product_color_id = need.product_color_id AND inv.deleted_at IS NULL
              WHERE COALESCE(inv.quantity, 0) - COALESCE(
                (SELECT SUM(si.quantity) FROM store_inventory si
                 WHERE si.product_color_id = need.product_color_id), 0) < need.q
            )`
      : await prisma.$queryRaw<Array<{ id: string }>>`
          SELECT o.id FROM orders o
          WHERE o.deleted_at IS NULL AND o.store_id IS NULL AND o.status = 'PLACED'
            AND NOT EXISTS (
              SELECT 1 FROM (
                SELECT product_color_id, SUM(quantity) AS q FROM order_items
                WHERE order_id = o.id GROUP BY product_color_id
              ) need
              LEFT JOIN store_inventory si
                ON si.product_color_id = need.product_color_id AND si.store_id = ${storeId}::uuid
              WHERE COALESCE(si.quantity, 0) < need.q
            )`;
    return rows.map((row) => row.id);
  }

  /**
   * Removes order stock from a store. Call alongside the website-total deduction: for the
   * default store that deduction alone lowers its remainder, so only the check runs here.
   */
  async take(tx: Prisma.TransactionClient, storeId: string, lines: StockLine[]): Promise<void> {
    const needed = aggregate(lines);
    const defaultStoreId = await this.getDefaultStoreId(tx);

    if (storeId === defaultStoreId) {
      if (!(await this.hasStock(storeId, lines, tx))) {
        throw new ApiError(409, 'This store does not have enough stock for every item in the order');
      }
      return;
    }

    for (const [productColorId, quantity] of needed) {
      const updated = await tx.storeInventory.updateMany({
        where: { storeId, productColorId, quantity: { gte: quantity } },
        data: { quantity: { decrement: quantity } },
      });
      if (updated.count === 0) {
        throw new ApiError(409, 'This store does not have enough stock for every item in the order');
      }
    }
  }

  /** Moves already-deducted order stock from one store to another (reassigning a confirmed order). */
  async transfer(
    tx: Prisma.TransactionClient,
    fromStoreId: string,
    toStoreId: string,
    lines: StockLine[],
  ): Promise<void> {
    if (fromStoreId === toStoreId) return;
    const defaultStoreId = await this.getDefaultStoreId(tx);

    if (toStoreId !== defaultStoreId) {
      await this.take(tx, toStoreId, lines);
    } else if (!(await this.hasStock(toStoreId, lines, tx))) {
      throw new ApiError(409, 'The target store does not have enough stock for every item in the order');
    }

    if (fromStoreId !== defaultStoreId) {
      const colorRows = await tx.productColor.findMany({
        where: { id: { in: lines.map((l) => l.productColorId) } },
        select: { id: true, productId: true },
      });
      const productByColor = new Map(colorRows.map((row) => [row.id, row.productId]));
      for (const [productColorId, quantity] of aggregate(lines)) {
        await tx.storeInventory.upsert({
          where: { storeId_productColorId: { storeId: fromStoreId, productColorId } },
          create: {
            storeId: fromStoreId,
            productColorId,
            productId: productByColor.get(productColorId)!,
            quantity,
          },
          update: { quantity: { increment: quantity } },
        });
      }
    }
  }

  /**
   * Sets one store's on-hand quantity. The website total moves by the same delta, so adding
   * stock at a branch makes it sellable online.
   */
  async setQuantity(storeId: string, productColorId: string, quantity: number, reason?: string) {
    if (!Number.isInteger(quantity) || quantity < 0) {
      throw new ApiError(400, 'Quantity must be a whole number of 0 or more');
    }

    await prisma.$transaction(async (tx) => {
      const store = await tx.store.findFirst({ where: { id: storeId, deletedAt: null } });
      if (!store) throw new ApiError(404, 'Store not found');

      const inventory = await tx.inventory.findFirst({
        where: { productColorId, deletedAt: null },
      });
      if (!inventory) throw new ApiError(404, 'This colour has no inventory record');

      const current = (await this.getQuantities(storeId, [productColorId], tx)).get(productColorId) ?? 0;
      const delta = quantity - current;
      if (delta === 0) return;

      if (!store.isDefault) {
        await tx.storeInventory.upsert({
          where: { storeId_productColorId: { storeId, productColorId } },
          create: { storeId, productColorId, productId: inventory.productId, quantity },
          update: { quantity },
        });
      }

      const newQty = inventory.quantity + delta;
      await tx.inventory.update({ where: { id: inventory.id }, data: { quantity: newQty } });
      await tx.inventoryHistory.create({
        data: {
          inventoryId: inventory.id,
          changeType: delta > 0 ? 'IN' : 'OUT',
          quantity: Math.abs(delta),
          previousQty: inventory.quantity,
          newQty,
          reason: reason || `Stock set at ${store.name}`,
          referenceId: storeId,
        },
      });
    });

    invalidateStockCaches();
  }

  /** When the default store changes, the old default gets real rows and the new one's rows fold into the remainder. */
  async handleDefaultChange(tx: Prisma.TransactionClient, oldDefaultId: string | null, newDefaultId: string) {
    if (oldDefaultId && oldDefaultId !== newDefaultId) {
      const [totals, others] = await Promise.all([
        tx.inventory.findMany({
          where: { deletedAt: null },
          select: { productId: true, productColorId: true, quantity: true },
        }),
        tx.storeInventory.groupBy({ by: ['productColorId'], _sum: { quantity: true } }),
      ]);
      const otherByColor = new Map(others.map((row) => [row.productColorId, row._sum.quantity ?? 0]));
      const rows = totals
        .map((row) => ({
          storeId: oldDefaultId,
          productId: row.productId,
          productColorId: row.productColorId,
          quantity: Math.max(0, row.quantity - (otherByColor.get(row.productColorId) ?? 0)),
        }))
        .filter((row) => row.quantity > 0);
      if (rows.length > 0) await tx.storeInventory.createMany({ data: rows, skipDuplicates: true });
    }
    await tx.storeInventory.deleteMany({ where: { storeId: newDefaultId } });
  }

  /** Stock stored at a deleted branch leaves the website total with it. */
  async removeStoreStock(tx: Prisma.TransactionClient, storeId: string): Promise<void> {
    const rows = await tx.storeInventory.findMany({ where: { storeId } });
    for (const row of rows) {
      if (row.quantity > 0) {
        await tx.inventory.updateMany({
          where: { productColorId: row.productColorId, deletedAt: null },
          data: { quantity: { decrement: row.quantity } },
        });
      }
    }
    await tx.storeInventory.deleteMany({ where: { storeId } });
  }

  /** Paginated stock list for one store (Stock page). */
  async list(storeId: string, query: Record<string, string> = {}) {
    const { page, limit, skip } = parsePagination(query);
    const search = query.search?.trim();
    const where: Prisma.ProductColorWhereInput = {
      deletedAt: null,
      product: {
        deletedAt: null,
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { sku: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
    };

    const [colors, total] = await Promise.all([
      prisma.productColor.findMany({
        where,
        select: {
          id: true,
          name: true,
          hexCode: true,
          product: { select: { id: true, name: true, sku: true, category: { select: { name: true } } } },
        },
        orderBy: [{ product: { createdAt: 'desc' } }, { sortOrder: 'asc' }],
        skip,
        take: limit,
      }),
      prisma.productColor.count({ where }),
    ]);

    const colorIds = colors.map((c) => c.id);
    const [onHand, totals] = await Promise.all([
      this.getQuantities(storeId, colorIds),
      prisma.inventory.findMany({
        where: { productColorId: { in: colorIds }, deletedAt: null },
        select: { productColorId: true, quantity: true },
      }),
    ]);
    const totalByColor = new Map(totals.map((row) => [row.productColorId, row.quantity]));

    const items = colors.map((color) => ({
      productColorId: color.id,
      colorName: color.name,
      hexCode: color.hexCode,
      productId: color.product.id,
      productName: color.product.name,
      sku: color.product.sku,
      categoryName: color.product.category?.name ?? null,
      quantity: onHand.get(color.id) ?? 0,
      websiteTotal: totalByColor.get(color.id) ?? 0,
    }));

    return { items, meta: buildPaginationMeta(page, limit, total) };
  }
}

export const storeStockService = new StoreStockService();
