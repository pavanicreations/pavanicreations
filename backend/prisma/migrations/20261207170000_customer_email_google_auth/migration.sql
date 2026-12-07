-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "customer_id" UUID;

-- AlterTable
ALTER TABLE "customers" ADD COLUMN     "google_id" TEXT,
ADD COLUMN     "login_email" TEXT,
ADD COLUMN     "password_hash" TEXT,
ALTER COLUMN "phone" DROP NOT NULL;

-- DropTable
DROP TABLE "customer_otp_challenges";

-- CreateIndex
CREATE INDEX "orders_customer_id_idx" ON "orders"("customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "customers_login_email_key" ON "customers"("login_email");

-- CreateIndex
CREATE UNIQUE INDEX "customers_google_id_key" ON "customers"("google_id");

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
