import { createApp } from './app';
import { env } from './config/env';
import { prisma } from './db/client';
import { recoverInterruptedRuns } from './orchestrator/orchestrator';

async function start(): Promise<void> {
  const recovered = await recoverInterruptedRuns(prisma);
  if (recovered > 0) console.log(`Marked ${recovered} interrupted investigation(s) as FAILED; they can be re-run.`);
  createApp().listen(env.PORT, () => {
    console.log(`SupplyChainIQ API listening on http://localhost:${env.PORT}`);
  });
}

start().catch((error: unknown) => {
  console.error('API failed to start:', error instanceof Error ? error.message : 'unknown');
  process.exitCode = 1;
});
