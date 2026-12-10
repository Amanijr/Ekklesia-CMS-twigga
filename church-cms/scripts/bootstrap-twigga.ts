/**
 * Bootstrap the Twigga platform plane:
 * permissions catalogue, schema markers, and one platform operator.
 * Does not create a church and does not delete existing documents.
 *
 * Usage: pnpm twigga:bootstrap
 */
import {
  bootstrapPin,
  ensurePlatformOperator,
  loadLocalEnv,
  upsertPermissionCatalogue,
  writeSchemaMarkers,
} from './twigga-bootstrap-lib.ts';

async function main() {
  loadLocalEnv();
  const createdPermissions = await upsertPermissionCatalogue();
  await writeSchemaMarkers();
  const operatorId = await ensurePlatformOperator(bootstrapPin());
  console.log(
    JSON.stringify({
      ok: true,
      createdPermissions,
      operatorReady: Boolean(operatorId),
    }),
  );
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'bootstrap failed';
  console.error(message);
  process.exit(1);
});
