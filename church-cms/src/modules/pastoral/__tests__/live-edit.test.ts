import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  detectLiveEditRisks,
  diffPastoralSnapshots,
  isAudienceWidened,
  shouldShowEditedLabel,
} from '../live-edit.ts';
import { listPastoralContentsQuerySchema } from '../schemas.ts';

describe('isAudienceWidened', () => {
  it('detects switch to all_members', () => {
    assert.equal(
      isAudienceWidened(
        [{ audienceType: 'organisational_unit', organisationalUnitId: 'u1' }],
        [{ audienceType: 'all_members' }],
      ),
      true,
    );
  });

  it('detects new unit', () => {
    assert.equal(
      isAudienceWidened(
        [{ audienceType: 'organisational_unit', organisationalUnitId: 'u1' }],
        [
          { audienceType: 'organisational_unit', organisationalUnitId: 'u1' },
          { audienceType: 'organisational_unit', organisationalUnitId: 'u2' },
        ],
      ),
      true,
    );
  });

  it('allows narrowing', () => {
    assert.equal(
      isAudienceWidened(
        [
          { audienceType: 'organisational_unit', organisationalUnitId: 'u1' },
          { audienceType: 'organisational_unit', organisationalUnitId: 'u2' },
        ],
        [{ audienceType: 'organisational_unit', organisationalUnitId: 'u1' }],
      ),
      false,
    );
  });
});

describe('detectLiveEditRisks', () => {
  const base = {
    contentType: 'sermon',
    authoringUnitId: 'u1' as string | null,
    organisationalUnitId: 'u1' as string | null,
    showInHome: false,
  };

  it('allows title-only typo fix', () => {
    assert.deepEqual(
      detectLiveEditRisks({
        existing: base,
        existingAudiences: [
          { audienceType: 'organisational_unit', organisationalUnitId: 'u1' },
        ],
        body: { title: 'Fixed title' },
      }),
      [],
    );
  });

  it('blocks content type change', () => {
    const risks = detectLiveEditRisks({
      existing: base,
      existingAudiences: [],
      body: { contentType: 'devotional' },
    });
    assert.equal(risks[0]?.code, 'content_type_changed');
  });

  it('blocks author change', () => {
    const risks = detectLiveEditRisks({
      existing: base,
      existingAudiences: [],
      body: { authoringUnitId: 'u2' },
    });
    assert.equal(risks[0]?.code, 'author_changed');
  });

  it('blocks adding notification surface', () => {
    const risks = detectLiveEditRisks({
      existing: base,
      existingAudiences: [],
      body: { showInHome: true },
    });
    assert.equal(risks[0]?.code, 'notification_surface_added');
  });

  it('blocks audience widening', () => {
    const risks = detectLiveEditRisks({
      existing: base,
      existingAudiences: [
        { audienceType: 'organisational_unit', organisationalUnitId: 'u1' },
      ],
      body: {
        audiences: [{ audienceType: 'all_members' }],
      },
    });
    assert.equal(risks[0]?.code, 'audience_widened');
  });
});

describe('diffPastoralSnapshots', () => {
  it('returns per-field before/after', () => {
    const fields = diffPastoralSnapshots(
      { title: 'A', body: 'same', showInHome: true },
      { title: 'B', body: 'same', showInHome: true },
    );
    assert.equal(fields.length, 1);
    assert.deepEqual(fields[0], {
      field: 'title',
      before: 'A',
      after: 'B',
    });
  });
});

describe('listPastoralContentsQuerySchema', () => {
  it('parses comma-separated statuses', () => {
    const q = listPastoralContentsQuerySchema.parse({
      status: 'draft,rejected',
      limit: '20',
    });
    assert.deepEqual(q.status, ['draft', 'rejected']);
    assert.equal(q.limit, 20);
  });
});

describe('shouldShowEditedLabel', () => {
  it('hides Edited when editedAt is missing or not after publish', () => {
    assert.equal(shouldShowEditedLabel(null, '2026-01-01T00:00:00.000Z'), false);
    assert.equal(
      shouldShowEditedLabel(
        '2026-01-01T00:00:00.000Z',
        '2026-01-02T00:00:00.000Z',
      ),
      false,
    );
    assert.equal(
      shouldShowEditedLabel(
        '2026-01-02T00:00:00.000Z',
        '2026-01-02T00:00:00.000Z',
      ),
      false,
    );
  });

  it('shows Edited only when editedAt is after publishedAt', () => {
    assert.equal(
      shouldShowEditedLabel(
        '2026-01-03T12:00:00.000Z',
        '2026-01-02T00:00:00.000Z',
      ),
      true,
    );
  });
});

describe('live edit audit contract', () => {
  it('documents required audit action + version metadata shape', () => {
    // Service liveEditPastoralContent writes this after insertContentVersion.
    const audit = {
      action: 'pastoral_content.live_edited',
      entityType: 'pastoral_content',
      metadata: {
        fields: ['title'],
        versionNo: 2,
        status: 'published',
      },
    };
    assert.equal(audit.action, 'pastoral_content.live_edited');
    assert.equal(typeof audit.metadata.versionNo, 'number');
    assert.ok(audit.metadata.versionNo >= 1);
  });
});
