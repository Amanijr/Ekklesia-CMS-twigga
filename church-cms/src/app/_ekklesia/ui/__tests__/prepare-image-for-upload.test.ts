import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('prepareImageForUpload', () => {
  it('re-encodes oversized images even when already under 2048px', () => {
    const source = fs.readFileSync(
      path.join(root, 'prepare-image-for-upload.ts'),
      'utf8',
    );
    assert.match(source, /TARGET_MAX_BYTES\s*=\s*1_800_000/);
    assert.match(source, /MAX_EDGE\s*=\s*2048/);
    // Must not early-return solely on longEdge (that left multi-MB phone
    // JPEGs untouched and triggered Vercel 413s on profile/hero uploads).
    assert.doesNotMatch(
      source,
      /if\s*\(\s*longEdge\s*<=\s*MAX_EDGE\s*\)\s*return\s+file/,
    );
  });

  it('is used by profile photo and church branding uploads', () => {
    const appRoot = path.join(root, '..', '..');
    const profile = fs.readFileSync(
      path.join(appRoot, '(member)/profile/profile-client.tsx'),
      'utf8',
    );
    const branding = fs.readFileSync(
      path.join(appRoot, '(admin)/admin/settings/church-profile-form.tsx'),
      'utf8',
    );
    assert.match(profile, /prepareImageForUpload\(photoFile\)/);
    assert.match(branding, /prepareImageForUpload\(coverFile\)/);
    assert.match(branding, /prepareImageForUpload\(logoFile\)/);
  });
});
