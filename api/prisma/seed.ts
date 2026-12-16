// Seeds the simulated "Meridian Motors" demo dataset (Simulated demo data).
import { PrismaClient } from '@prisma/client';
import { seedDatabase } from '../src/db/seed-data';

const prisma = new PrismaClient();

seedDatabase(prisma)
  .then((summary) => {
    console.log('Seeded simulated demo data (Meridian Motors):');
    console.table(summary);
  })
  .catch((error: unknown) => {
    console.error('Seed failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
