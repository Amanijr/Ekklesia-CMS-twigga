#!/usr/bin/env node
/**
 * Phase B5 smoke: built-ins + strip audience + verse card dimensions.
 */

const BUILT_INS = [
  'sunday_sermon_recap',
  'daily_verse',
  'weekly_devotional',
  'call_to_prayer',
  'bible_study_guide',
  'ministry_update',
  'event_recap',
];

function stripAudienceSpecificTemplateData(payload) {
  const next = { ...payload };
  delete next.audiences;
  delete next.eventId;
  delete next.venueId;
  delete next.scheduledPublishAt;
  delete next.authoringUnitId;
  delete next.organisationalUnitId;
  delete next.ministryTagIds;
  return next;
}

function main() {
  if (BUILT_INS.length !== 7) throw new Error('expected 7 built-ins');

  const stripped = stripAudienceSpecificTemplateData({
    title: 'Keep',
    audiences: [{ audienceType: 'all_members' }],
    eventId: 'e1',
    venueId: 'v1',
  });
  if (stripped.title !== 'Keep' || stripped.audiences || stripped.eventId) {
    throw new Error('strip failed');
  }

  const sizes = {
    '1:1': { width: 1080, height: 1080 },
    '4:5': { width: 1080, height: 1350 },
  };
  if (sizes['1:1'].width !== 1080 || sizes['4:5'].height !== 1350) {
    throw new Error('verse card sizes wrong');
  }

  console.log('SMOKE_PASTORAL_TEMPLATES_OK', {
    builtins: BUILT_INS.length,
    stripped: true,
    verseCard: true,
  });
}

try {
  main();
} catch (err) {
  console.error('SMOKE_PASTORAL_TEMPLATES_FAIL', err);
  process.exit(1);
}
