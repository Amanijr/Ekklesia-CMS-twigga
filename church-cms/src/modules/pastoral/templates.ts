/**
 * Built-in pastoral composer templates (Phase B5).
 * nameKey / descriptionKey resolve under AdminPastoral.template.*
 */

export type BuiltInTemplateId =
  | 'sunday_sermon_recap'
  | 'daily_verse'
  | 'weekly_devotional'
  | 'call_to_prayer'
  | 'bible_study_guide'
  | 'ministry_update'
  | 'event_recap';

export type TemplateAspect = '16:9' | '4:5' | '1:1';

export type BuiltInTemplate = {
  id: BuiltInTemplateId;
  contentType: string;
  nameKey: string;
  descriptionKey: string;
  defaults: {
    surfaces: { showInHome: boolean; showInSpiritualGrowth: boolean };
    interactions: {
      reactionsEnabled: boolean;
      commentsEnabled: boolean;
      repliesEnabled: boolean;
      shareEnabled: boolean;
    };
    aspect: TemplateAspect;
    fields: {
      title?: string;
      summary?: string;
      body?: string;
      verseText?: string;
      speakerName?: string;
      sermonDate?: string;
      prayerPoints?: string[];
      reflectionQuestions?: string[];
      suggestVerseCard?: boolean;
      preferMinistryAuthor?: boolean;
      suggestEventLink?: boolean;
      suggestCarousel?: boolean;
    };
  };
  fieldPrompts: string[];
};

export const BUILT_IN_TEMPLATES: readonly BuiltInTemplate[] = [
  {
    id: 'sunday_sermon_recap',
    contentType: 'sermon',
    nameKey: 'template.sundaySermonRecap.name',
    descriptionKey: 'template.sundaySermonRecap.description',
    defaults: {
      surfaces: { showInHome: true, showInSpiritualGrowth: true },
      interactions: {
        reactionsEnabled: true,
        commentsEnabled: true,
        repliesEnabled: true,
        shareEnabled: true,
      },
      aspect: '16:9',
      fields: {
        title: '',
        summary: '',
        speakerName: '',
        sermonDate: '',
      },
    },
    fieldPrompts: ['speakerName', 'sermonDate', 'summary', 'body'],
  },
  {
    id: 'daily_verse',
    contentType: 'bible_verse',
    nameKey: 'template.dailyVerse.name',
    descriptionKey: 'template.dailyVerse.description',
    defaults: {
      surfaces: { showInHome: true, showInSpiritualGrowth: true },
      interactions: {
        reactionsEnabled: true,
        commentsEnabled: false,
        repliesEnabled: false,
        shareEnabled: true,
      },
      aspect: '1:1',
      fields: {
        title: '',
        verseText: '',
        suggestVerseCard: true,
      },
    },
    fieldPrompts: ['verseText', 'title', 'bibleTranslation'],
  },
  {
    id: 'weekly_devotional',
    contentType: 'devotional',
    nameKey: 'template.weeklyDevotional.name',
    descriptionKey: 'template.weeklyDevotional.description',
    defaults: {
      surfaces: { showInHome: true, showInSpiritualGrowth: true },
      interactions: {
        reactionsEnabled: true,
        commentsEnabled: true,
        repliesEnabled: true,
        shareEnabled: true,
      },
      aspect: '4:5',
      fields: { title: '', summary: '', body: '' },
    },
    fieldPrompts: ['title', 'summary', 'body', 'scriptureReferences'],
  },
  {
    id: 'call_to_prayer',
    contentType: 'prayer_resource',
    nameKey: 'template.callToPrayer.name',
    descriptionKey: 'template.callToPrayer.description',
    defaults: {
      surfaces: { showInHome: true, showInSpiritualGrowth: true },
      interactions: {
        reactionsEnabled: true,
        commentsEnabled: true,
        repliesEnabled: false,
        shareEnabled: true,
      },
      aspect: '4:5',
      fields: {
        title: '',
        summary: '',
        prayerPoints: [''],
      },
    },
    fieldPrompts: ['title', 'prayerPoints', 'body'],
  },
  {
    id: 'bible_study_guide',
    contentType: 'bible_study',
    nameKey: 'template.bibleStudyGuide.name',
    descriptionKey: 'template.bibleStudyGuide.description',
    defaults: {
      surfaces: { showInHome: false, showInSpiritualGrowth: true },
      interactions: {
        reactionsEnabled: true,
        commentsEnabled: true,
        repliesEnabled: true,
        shareEnabled: true,
      },
      aspect: '4:5',
      fields: {
        title: '',
        summary: '',
        reflectionQuestions: [''],
      },
    },
    fieldPrompts: ['title', 'reflectionQuestions', 'scriptureReferences', 'body'],
  },
  {
    id: 'ministry_update',
    contentType: 'ministry_publication',
    nameKey: 'template.ministryUpdate.name',
    descriptionKey: 'template.ministryUpdate.description',
    defaults: {
      surfaces: { showInHome: true, showInSpiritualGrowth: false },
      interactions: {
        reactionsEnabled: true,
        commentsEnabled: true,
        repliesEnabled: true,
        shareEnabled: true,
      },
      aspect: '16:9',
      fields: {
        title: '',
        summary: '',
        body: '',
        preferMinistryAuthor: true,
      },
    },
    fieldPrompts: ['title', 'summary', 'body', 'authoringUnitId'],
  },
  {
    id: 'event_recap',
    contentType: 'pastoral_message',
    nameKey: 'template.eventRecap.name',
    descriptionKey: 'template.eventRecap.description',
    defaults: {
      surfaces: { showInHome: true, showInSpiritualGrowth: false },
      interactions: {
        reactionsEnabled: true,
        commentsEnabled: true,
        repliesEnabled: true,
        shareEnabled: true,
      },
      aspect: '16:9',
      fields: {
        title: '',
        summary: '',
        body: '',
        suggestEventLink: true,
        suggestCarousel: true,
      },
    },
    fieldPrompts: ['title', 'summary', 'body', 'eventId'],
  },
] as const;

export function getBuiltInTemplate(
  id: string,
): BuiltInTemplate | undefined {
  return BUILT_IN_TEMPLATES.find((t) => t.id === id);
}

function starterList(values: string[] | undefined): string[] {
  if (!values?.length) return [];
  const trimmed = values.map((v) => v.trim()).filter(Boolean);
  // Keep one empty starter row when the template seeds a blank prompt line.
  return trimmed.length > 0 ? trimmed : [''];
}

/** Map a built-in onto composer / create-draft fields (no audience/event/venue). */
export function applyBuiltInTemplate(id: string): {
  contentType: string;
  title: string;
  summary: string;
  body: string;
  verseText: string;
  speakerName: string;
  sermonDate: string;
  prayerPoints: string[];
  reflectionQuestions: string[];
  showInHome: boolean;
  showInSpiritualGrowth: boolean;
  reactionsEnabled: boolean;
  commentsEnabled: boolean;
  repliesEnabled: boolean;
  shareEnabled: boolean;
  aspect: TemplateAspect;
  fieldPrompts: string[];
  suggestVerseCard: boolean;
  preferMinistryAuthor: boolean;
  suggestEventLink: boolean;
  suggestCarousel: boolean;
} | null {
  const t = getBuiltInTemplate(id);
  if (!t) return null;
  const f = t.defaults.fields;
  return {
    contentType: t.contentType,
    title: f.title ?? '',
    summary: f.summary ?? '',
    body: f.body ?? '',
    verseText: f.verseText ?? '',
    speakerName: f.speakerName ?? '',
    sermonDate: f.sermonDate ?? '',
    prayerPoints: starterList(f.prayerPoints),
    reflectionQuestions: starterList(f.reflectionQuestions),
    showInHome: t.defaults.surfaces.showInHome,
    showInSpiritualGrowth: t.defaults.surfaces.showInSpiritualGrowth,
    reactionsEnabled: t.defaults.interactions.reactionsEnabled,
    commentsEnabled: t.defaults.interactions.commentsEnabled,
    repliesEnabled: t.defaults.interactions.repliesEnabled,
    shareEnabled: t.defaults.interactions.shareEnabled,
    aspect: t.defaults.aspect,
    fieldPrompts: [...t.fieldPrompts],
    suggestVerseCard: Boolean(f.suggestVerseCard),
    preferMinistryAuthor: Boolean(f.preferMinistryAuthor),
    suggestEventLink: Boolean(f.suggestEventLink),
    suggestCarousel: Boolean(f.suggestCarousel),
  };
}

/** Strip audience / event / venue / schedule from a content-like payload. */
export function stripAudienceSpecificTemplateData(
  payload: Record<string, unknown>,
): Record<string, unknown> {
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
