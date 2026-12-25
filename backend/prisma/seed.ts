import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

/** Creates the admin account only. Requires ADMIN_EMAIL + ADMIN_PASSWORD; optional ADMIN_NAME. */
async function main() {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email) throw new Error('Set ADMIN_EMAIL in .env to create the admin account');
  if (!password) throw new Error('Set ADMIN_PASSWORD in .env to create the admin account');
  const name = process.env.ADMIN_NAME || 'Pavani Admin';
  const passwordHash = await bcrypt.hash(password, 12);

  const admin = await prisma.admin.upsert({
    where: { email },
    update: { passwordHash, name, role: 'super_admin', isActive: true },
    create: { email, passwordHash, name, role: 'super_admin' },
  });

  console.log(`Admin ready: ${admin.email}`);
}

main()
  .catch((error) => {
    console.error('Seeding failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
