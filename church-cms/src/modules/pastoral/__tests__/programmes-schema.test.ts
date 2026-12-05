import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  completeProgrammeDayBodySchema,
  createProgrammeBodySchema,
  updateProgrammeBodySchema,
} from '../programmes.ts';
import { analyticsSourceTables } from '../analytics.ts';

describe('pastoral programme schemas', () => {
  it('creates a programme with optional days', () => {
    const parsed = createProgrammeBodySchema.parse({
      title: '7-Day Prayer',
      durationDays: 7,
      items: [
        {
          contentId: '01900000-0000-7000-8000-000000000001',
          dayNumber: 1,
        },
      ],
    });
    assert.equal(parsed.title, '7-Day Prayer');
    assert.equal(parsed.items?.length, 1);
  });

  it('rejects empty update patches', () => {
    assert.throws(() => updateProgrammeBodySchema.parse({}));
  });

  it('requires day number for progress', () => {
    assert.throws(() => completeProgrammeDayBodySchema.parse({}));
    assert.equal(
      completeProgrammeDayBodySchema.parse({ dayNumber: 3 }).dayNumber,
      3,
    );
  });
});

describe('pastoral analytics privacy', () => {
  it('does not query private member activity tables', () => {
    const tables = analyticsSourceTables();
    assert.equal(tables.includes('member_spiritual_reflections'), false);
    assert.equal(tables.includes('member_spiritual_bookmarks'), false);
    assert.equal(tables.includes('member_spiritual_progress'), false);
    assert.equal(tables.includes('member_programme_enrolments'), false);
  });
});
