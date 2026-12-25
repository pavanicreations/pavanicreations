-- Track Shiprocket pickup registration done from the admin panel
ALTER TABLE "stores" ADD COLUMN "shiprocket_pickup_id" INTEGER;
ALTER TABLE "stores" ADD COLUMN "shiprocket_synced_at" TIMESTAMP(3);
ALTER TABLE "stores" ADD COLUMN "shiprocket_sync_error" TEXT;
