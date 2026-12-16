// Seeds the simulated "Meridian Motors" demo dataset (Simulated demo data).
// Usage: tsx prisma/seed.ts             -> clear and recreate everything
//        tsx prisma/seed.ts --if-empty  -> seed only an empty database (used by the Docker container on start)
import { PrismaClient } from '@prisma/client';
import { seedDatabase, seedIfEmpty } from '../src/db/seed-data';

const prisma = new PrismaClient();
const ifEmpty = process.argv.includes('--if-empty');

(ifEmpty ? seedIfEmpty(prisma) : seedDatabase(prisma))
  .then((summary) => {
    if (!summary) {
      console.log('Database already contains data; seed skipped.');
      return;
    }
    console.log('Seeded simulated demo data (Meridian Motors):');
    console.table(summary);
  })
  .catch((error: unknown) => {
    console.error('Seed failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
