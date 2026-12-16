import { execSync } from 'node:child_process';

/** Creates a fresh test database from the Prisma schema once per test run (SQLite by default). */
export default function setup(): void {
  const schema = process.env.TEST_PRISMA_SCHEMA ? ` --schema ${process.env.TEST_PRISMA_SCHEMA}` : '';
  execSync(`npx prisma db push --force-reset --skip-generate${schema}`, {
    stdio: 'ignore',
    env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'file:./test.db', PRISMA_HIDE_UPDATE_MESSAGE: '1' },
  });
}
