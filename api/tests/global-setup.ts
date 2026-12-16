import { execSync } from 'node:child_process';

/** Creates a fresh SQLite test database from the Prisma schema once per test run. */
export default function setup(): void {
  execSync('npx prisma db push --force-reset --skip-generate', {
    stdio: 'ignore',
    env: { ...process.env, DATABASE_URL: 'file:./test.db', PRISMA_HIDE_UPDATE_MESSAGE: '1' },
  });
}
