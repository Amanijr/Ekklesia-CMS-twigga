import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { updatePastoralContentBodySchema } from '../schemas.ts';

/**
 * Mirrors service restoreBodyFromSnapshot field extraction so we can
 * unit-test snapshot → update payload without a DB.
 */
function restoreBodyFromSnapshot(snapshot: Record<string, unknown>) {
  const str = (key: string) =>
    typeof snapshot[key] === 'string' ? (snapshot[key] as string) : undefined;
  const bool = (key: string) =>
    typeof snapshot[key] === 'boolean' ? (snapshot[key] as boolean) : undefined;
  const num = (key: string) =>
    typeof snapshot[key] === 'number' ? (snapshot[key] as number) : undefined;
  const strList = (key: string) =>
    Array.isArray(snapshot[key])
      ? (snapshot[key] as unknown[]).filter(
          (v): v is string => typeof v === 'string',
        )
      : undefined;

  return {
    contentType: str('contentType'),
    title: str('title'),
    summary: str('summary'),
    body: str('body'),
    bodyFormat: str('bodyFormat'),
    scriptureReferences: strList('scriptureReferences'),
    reflectionQuestions: strList('reflectionQuestions'),
    prayerPoints: strList('prayerPoints'),
    verseText: str('verseText'),
    bibleTranslation: str('bibleTranslation'),
    speakerName: str('speakerName'),
    sermonDate: str('sermonDate'),
    authorLabel: str('authorLabel'),
    estimatedReadMinutes: num('estimatedReadMinutes'),
    durationSeconds: num('durationSeconds'),
    showInHome: bool('showInHome'),
    showInSpiritualGrowth: bool('showInSpiritualGrowth'),
  };
}

describe('pastoral version restore payload', () => {
  it('builds a valid update body from a content snapshot', () => {
    const snapshot = {
      id: '01900000-0000-7000-8000-000000000099',
      contentType: 'devotional',
      title: 'Morning mercy',
      summary: 'A short word',
      body: 'Grace for today.',
      bodyFormat: 'markdown',
      scriptureReferences: ['Psalm 23:1'],
      reflectionQuestions: ['Where did you see mercy?'],
      prayerPoints: [],
      verseText: null,
      bibleTranslation: null,
      speakerName: null,
      sermonDate: null,
      authorLabel: 'Pastor Amani',
      estimatedReadMinutes: 4,
      durationSeconds: null,
      showInHome: true,
      showInSpiritualGrowth: true,
      status: 'draft',
    };

    const body = restoreBodyFromSnapshot(snapshot);
    const parsed = updatePastoralContentBodySchema.parse(body);
    assert.equal(parsed.title, 'Morning mercy');
    assert.equal(parsed.contentType, 'devotional');
    assert.equal(parsed.estimatedReadMinutes, 4);
    assert.deepEqual(parsed.scriptureReferences, ['Psalm 23:1']);
    assert.equal(parsed.showInHome, true);
  });

  it('accepts a bible verse snapshot', () => {
    const body = restoreBodyFromSnapshot({
      contentType: 'bible_verse',
      title: 'John 3:16',
      verseText: 'For God so loved the world…',
      bibleTranslation: 'ESV',
      scriptureReferences: ['John 3:16'],
      showInHome: false,
      showInSpiritualGrowth: true,
    });
    const parsed = updatePastoralContentBodySchema.parse(body);
    assert.equal(parsed.verseText, 'For God so loved the world…');
    assert.equal(parsed.bibleTranslation, 'ESV');
    assert.equal(parsed.showInHome, false);
  });

  it('ignores non-string list entries in snapshot arrays', () => {
    const body = restoreBodyFromSnapshot({
      contentType: 'prayer_resource',
      title: 'Intercession',
      prayerPoints: ['Peace in our city', 42, null, 'Wisdom for leaders'],
    });
    const parsed = updatePastoralContentBodySchema.parse(body);
    assert.deepEqual(parsed.prayerPoints, [
      'Peace in our city',
      'Wisdom for leaders',
    ]);
  });
});
