import type { Db } from '@/platform/db/client';
import {
  codeNamespaceForUnitKind,
  type CodeNamespaceKey,
} from './constants';
import { allocateChurchCodeTwigga } from './units-twigga';
import { twiggaGetDocument } from '@/platform/twigga/document';
import { CODE_NAMESPACES } from './constants';

export { codeNamespaceForUnitKind };

/**
 * Allocate the next human-readable code for a church namespace.
 * Codes are immutable once assigned; never reused.
 */
export async function allocateChurchCode(
  _db: Db,
  churchId: string,
  key: CodeNamespaceKey,
): Promise<string> {
  return allocateChurchCodeTwigga(churchId, key);
}

export async function peekNextCodeValue(
  _db: Db,
  churchId: string,
  key: CodeNamespaceKey,
): Promise<number> {
  const { namespace } = CODE_NAMESPACES[key];
  const fields = await twiggaGetDocument(
    `churches/${churchId}/code_sequences`,
    namespace,
  );
  return typeof fields?.nextValue === 'number' && Number.isFinite(fields.nextValue)
    ? fields.nextValue
    : 1;
}
