import { prisma } from '@/config/database';
import { localStorageService } from '@/integrations/local-storage.service';
import { ApiError } from '@/shared/api-response';
import { invalidateCache } from '@/utils/memory-cache';
import { realtime } from '@/realtime/emitter';

const OUR_STORY_IMAGE_KEY = 'our_story_image_url';
const OUR_STORY_PUBLIC_ID_KEY = 'our_story_image_public_id';
const INVOICE_SIGNATURE_URL_KEY = 'invoice_signature_url';
const INVOICE_SIGNATURE_PUBLIC_ID_KEY = 'invoice_signature_public_id';
const QUICK_PICKUP_LAT_KEY = 'quick_pickup_lat';
const QUICK_PICKUP_LNG_KEY = 'quick_pickup_lng';
const QUICK_DELIVERY_START_KEY = 'quick_delivery_start';
const QUICK_DELIVERY_END_KEY = 'quick_delivery_end';
const QUICK_HOLIDAYS_KEY = 'quick_holidays';
const QUICK_INSTANT_FREE_KEY = 'quick_instant_delivery_free';
/** Business timezone for Instant / Quick acceptance. */
const QUICK_TIMEZONE = 'Asia/Kolkata';

export type QuickScheduleStatus =
  { available: true } | { available: false; reason: 'holiday' | 'outside_hours'; message: string };

function parseHm(value: unknown): { hours: number; minutes: number } | null {
  const raw = String(value ?? '').trim();
  const match = /^(\d{1,2}):(\d{2})$/.exec(raw);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (
    !Number.isFinite(hours) ||
    !Number.isFinite(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }
  return { hours, minutes };
}

function formatHmLabel(hm: { hours: number; minutes: number }): string {
  const d = new Date(2000, 0, 1, hm.hours, hm.minutes);
  return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
}

function normalizeHolidayDates(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out = new Set<string>();
  for (const item of value) {
    const day = String(item ?? '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(day)) out.add(day);
  }
  return [...out].sort();
}

function getZonedDateParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value);
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour'),
    minute: get('minute'),
  };
}

const PUBLIC_SETTINGS_TTL_MS = 30 * 1000;

let publicSettingsCache: { data: Record<string, unknown>; expiresAt: number } | null = null;

function invalidatePublicSettingsCache(): void {
  publicSettingsCache = null;
  invalidateCache('storefront:homepage');
  realtime.catalogChanged('settings');
}

export class SettingsService {
  async getAll(group?: string) {
    return prisma.setting.findMany({
      where: group ? { group } : undefined,
    });
  }

  async getByKey(key: string) {
    return prisma.setting.findUnique({ where: { key } });
  }

  async upsert(key: string, value: unknown, group = 'general') {
    const result = await prisma.setting.upsert({
      where: { key },
      update: {
        value: value as Parameters<typeof prisma.setting.upsert>[0]['update']['value'],
        group,
      },
      create: {
        key,
        value: value as Parameters<typeof prisma.setting.upsert>[0]['create']['value'],
        group,
      },
    });
    invalidatePublicSettingsCache();
    if (group === 'shipping') {
      invalidateCache('shipping-settings');
    }
    return result;
  }

  async getPublicSettings() {
    const now = Date.now();
    if (publicSettingsCache && publicSettingsCache.expiresAt > now) {
      return publicSettingsCache.data;
    }

    const settings = await prisma.setting.findMany({
      where: {
        group: { in: ['general', 'contact', 'social', 'shipping', 'home', 'announcement'] },
      },
    });

    const data = Object.fromEntries(settings.map((s) => [s.key, s.value]));
    publicSettingsCache = { data, expiresAt: now + PUBLIC_SETTINGS_TTL_MS };
    return data;
  }

  async getOurStoryImage() {
    const [image, publicId] = await Promise.all([
      this.getByKey(OUR_STORY_IMAGE_KEY),
      this.getByKey(OUR_STORY_PUBLIC_ID_KEY),
    ]);

    return {
      imageUrl: (image?.value as string) || null,
      publicId: (publicId?.value as string) || null,
    };
  }

  async uploadOurStoryImage(file: Express.Multer.File) {
    const existing = await this.getOurStoryImage();
    if (existing.publicId) {
      await localStorageService.deleteImage(existing.publicId);
    }

    const upload = await localStorageService.uploadImage(file.buffer, 'our-story');
    await this.upsert(OUR_STORY_IMAGE_KEY, upload.url, 'home');
    await this.upsert(OUR_STORY_PUBLIC_ID_KEY, upload.publicId, 'home');

    return {
      imageUrl: upload.url,
      publicId: upload.publicId,
    };
  }

  async deleteOurStoryImage() {
    const existing = await this.getOurStoryImage();
    if (existing.publicId) {
      await localStorageService.deleteImage(existing.publicId);
    }

    await prisma.setting.deleteMany({
      where: { key: { in: [OUR_STORY_IMAGE_KEY, OUR_STORY_PUBLIC_ID_KEY] } },
    });

    invalidatePublicSettingsCache();

    return { imageUrl: null, publicId: null };
  }

  async getInvoiceSignature() {
    const [image, publicId] = await Promise.all([
      this.getByKey(INVOICE_SIGNATURE_URL_KEY),
      this.getByKey(INVOICE_SIGNATURE_PUBLIC_ID_KEY),
    ]);

    return {
      imageUrl: (image?.value as string) || null,
      publicId: (publicId?.value as string) || null,
    };
  }

  async saveInvoiceSignature(dataUrl: string) {
    if (!dataUrl.startsWith('data:image/')) {
      throw new ApiError(400, 'Invalid signature data');
    }

    const base64 = dataUrl.split(',')[1];
    if (!base64) {
      throw new ApiError(400, 'Invalid signature data');
    }

    const buffer = Buffer.from(base64, 'base64');
    const existing = await this.getInvoiceSignature();
    if (existing.publicId) {
      await localStorageService.deleteImage(existing.publicId);
    }

    const upload = await localStorageService.uploadImage(buffer, 'invoice-signature');
    await this.upsert(INVOICE_SIGNATURE_URL_KEY, upload.url, 'invoice');
    await this.upsert(INVOICE_SIGNATURE_PUBLIC_ID_KEY, upload.publicId, 'invoice');

    return { imageUrl: upload.url, publicId: upload.publicId };
  }

  async deleteInvoiceSignature() {
    const existing = await this.getInvoiceSignature();
    if (existing.publicId) {
      await localStorageService.deleteImage(existing.publicId);
    }

    await prisma.setting.deleteMany({
      where: { key: { in: [INVOICE_SIGNATURE_URL_KEY, INVOICE_SIGNATURE_PUBLIC_ID_KEY] } },
    });

    return { imageUrl: null, publicId: null };
  }

  /** Pickup coordinates for Shiprocket Quick (admin Settings → Quick Delivery). */
  async getQuickPickupCoordinates(): Promise<{ latitude: number; longitude: number } | null> {
    const [latRow, lngRow] = await Promise.all([
      this.getByKey(QUICK_PICKUP_LAT_KEY),
      this.getByKey(QUICK_PICKUP_LNG_KEY),
    ]);
    const latitude = Number(latRow?.value);
    const longitude = Number(lngRow?.value);
    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      return null;
    }
    return { latitude, longitude };
  }

  /** When true, Instant / Quick delivery is charged as ₹0 at checkout. */
  async isQuickInstantDeliveryFree(): Promise<boolean> {
    const row = await this.getByKey(QUICK_INSTANT_FREE_KEY);
    const value = row?.value;
    if (value === true || value === 1) return true;
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      return normalized === 'true' || normalized === '1' || normalized === 'yes';
    }
    return false;
  }

  /**
   * Instant / Quick acceptance window (Asia/Kolkata).
   * - Holidays block Instant for the whole day.
   * - When start+end are set, Instant is only accepted inside that window.
   * - When times are not set, Instant is open any hour (holidays still apply).
   */
  async getQuickScheduleAvailability(at: Date = new Date()): Promise<QuickScheduleStatus> {
    const [startRow, endRow, holidaysRow] = await Promise.all([
      this.getByKey(QUICK_DELIVERY_START_KEY),
      this.getByKey(QUICK_DELIVERY_END_KEY),
      this.getByKey(QUICK_HOLIDAYS_KEY),
    ]);

    const zoned = getZonedDateParts(at, QUICK_TIMEZONE);
    const today = `${String(zoned.year).padStart(4, '0')}-${String(zoned.month).padStart(2, '0')}-${String(zoned.day).padStart(2, '0')}`;
    const holidays = normalizeHolidayDates(holidaysRow?.value);

    if (holidays.includes(today)) {
      return {
        available: false,
        reason: 'holiday',
        message: 'Instant delivery is not available today (holiday).',
      };
    }

    const start = parseHm(startRow?.value);
    const end = parseHm(endRow?.value);
    if (!start || !end) {
      return { available: true };
    }

    const nowMins = zoned.hour * 60 + zoned.minute;
    const startMins = start.hours * 60 + start.minutes;
    const endMins = end.hours * 60 + end.minutes;

    let inWindow: boolean;
    if (startMins === endMins) {
      inWindow = true;
    } else if (startMins < endMins) {
      inWindow = nowMins >= startMins && nowMins < endMins;
    } else {
      // Overnight window (e.g. 22:00 → 06:00)
      inWindow = nowMins >= startMins || nowMins < endMins;
    }

    if (!inWindow) {
      return {
        available: false,
        reason: 'outside_hours',
        message: `Instant delivery is available between ${formatHmLabel(start)} and ${formatHmLabel(end)}.`,
      };
    }

    return { available: true };
  }
}

export const settingsService = new SettingsService();
