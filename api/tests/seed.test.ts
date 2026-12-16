import { beforeEach, describe, expect, it } from 'vitest';
import { seedIfEmpty } from '../src/db/seed-data';
import { db } from './helpers';

describe('seedIfEmpty', () => {
  beforeEach(async () => {
    await db.organisation.deleteMany();
    await db.supplier.deleteMany({ where: { code: 'SUP-TEST' } });
  });

  it('seeds an empty database and leaves an existing one untouched', async () => {
    await db.user.deleteMany();
    const first = await seedIfEmpty(db);
    expect(first?.suppliers).toBe(10);
    await db.supplier.create({ data: { code: 'SUP-TEST', name: 'Kept Supplier', country: 'X', approvalStatus: 'APPROVED', certification: '-', onTimeRate: 1, avgLeadTimeDays: 1, qualityRating: 5, contactEmail: 'x@y.z' } });
    expect(await seedIfEmpty(db)).toBeNull();
    expect(await db.supplier.count({ where: { code: 'SUP-TEST' } })).toBe(1);
  });
});
