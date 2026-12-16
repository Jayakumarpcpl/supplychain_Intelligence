// Runs the simulated supplier-delay scenario end to end and prints every agent result (Simulated demo data).
// Usage: npm run scenario            (supplier delay)
//        npm run scenario -- transport (transport delay)
import { PrismaClient } from '@prisma/client';
import { seedDatabase } from '../src/db/seed-data';
import { createLlmService } from '../src/services/llm';
import { createLogger } from '../src/services/logger';
import { intakeMessage } from '../src/services/intake';
import { Orchestrator } from '../src/orchestrator/orchestrator';
import { SAMPLE_SUPPLIER_EMAIL, SAMPLE_CARRIER_MESSAGE } from '../src/domain/sample-messages';
import { toAuthUser } from '../src/services/auth';

async function main(): Promise<void> {
  const db = new PrismaClient();
  try {
    await seedDatabase(db);
    const logger = createLogger([], true);
    const llm = createLlmService(undefined, logger);
    const user = toAuthUser(await db.user.findUniqueOrThrow({ where: { email: 'procurement@meridian.demo' } }));
    const transport = process.argv.includes('transport');
    const intake = await intakeMessage(
      { db, llm, logger },
      { rawMessage: transport ? SAMPLE_CARRIER_MESSAGE : SAMPLE_SUPPLIER_EMAIL, source: transport ? 'SIMULATED_CARRIER_FEED' : 'SIMULATED_SUPPLIER_EMAIL', user },
    );
    console.log(`Simulated event -> ${intake.reference} (${intake.kind}), LLM provider: ${llm.providerName}`);
    const result = await new Orchestrator({ db, llm, logger }).runInvestigation(intake.disruptionId, user);
    console.log(`Investigation status: ${result.status}\n`);
    const executions = await db.agentExecution.findMany({ where: { disruptionId: intake.disruptionId }, orderBy: { createdAt: 'asc' } });
    for (const e of executions) {
      const out = e.output as { summary?: string; findings?: { message: string }[] } | null;
      console.log(`== ${e.agentName} [${e.status}] ${e.durationMs ?? 0}ms confidence=${e.confidence ?? '-'}`);
      console.log(`   ${out?.summary ?? e.error ?? ''}`);
      out?.findings?.forEach((f) => console.log(`   - ${f.message}`));
    }
    const plan = await db.recoveryPlan.findUnique({ where: { disruptionId: intake.disruptionId }, include: { options: true } });
    console.log(`\nRecovery plan (${plan?.status}, narrative ${plan?.narrativeSource}): recommended ${plan?.recommendedOptionKey}`);
    plan?.options.forEach((o) => console.log(`   ${o.key} ${o.title}: ${o.estimatedCost} (${o.costFormula}) feasible=${o.feasible}`));
    console.log(`\nPurchase orders in DB: ${await db.purchaseOrder.count()} (unchanged: agents never create POs)`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
