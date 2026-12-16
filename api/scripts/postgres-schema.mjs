// Writes prisma/postgres/schema.prisma: the same schema with the PostgreSQL provider.
// Used by CI to prove the schema is PostgreSQL-ready (the prototype runs on SQLite).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = readFileSync(join(root, 'prisma', 'schema.prisma'), 'utf8');
const target = source.replace(/provider\s*=\s*"sqlite"/, 'provider = "postgresql"');
if (target === source) throw new Error('SQLite provider not found in schema.prisma');
mkdirSync(join(root, 'prisma', 'postgres'), { recursive: true });
writeFileSync(join(root, 'prisma', 'postgres', 'schema.prisma'), target);
console.log('Wrote prisma/postgres/schema.prisma (provider = postgresql)');
