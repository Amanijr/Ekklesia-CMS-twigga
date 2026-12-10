/**
 * Seed fake verification churches and users on Twigga.
 * Existing documents are kept. Does not create real member records.
 *
 * Usage: pnpm twigga:seed
 */
import {
  bootstrapPin,
  ensurePlatformOperator,
  loadLocalEnv,
  missingVerificationFixtures,
  seedVerificationFixtures,
  writeSchemaMarkers,
} from './twigga-bootstrap-lib.ts';

async function main() {
  loadLocalEnv();
  await writeSchemaMarkers();
  const pin = bootstrapPin();
  let missing: string[] = [];
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const operatorId = await ensurePlatformOperator(pin);
    await seedVerificationFixtures(operatorId, pin);
    missing = await missingVerificationFixtures();
    if (missing.length === 0) break;
  }
  if (missing.length > 0) {
    throw new Error(`Verification fixtures missing after seed: ${missing.length}`);
  }
  console.log(JSON.stringify({ ok: true, seeded: 'verification-fixtures' }));
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'seed failed';
  console.error(message);
  process.exit(1);
});
