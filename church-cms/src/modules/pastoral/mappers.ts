import type {
  pastoralContentAudiences,
  pastoralContentMedia,
  pastoralContentMinistryTags,
  pastoralContentTranslations,
  pastoralContents,
} from './db-schema';

type Content = typeof pastoralContents.$inferSelect;
type Audience = typeof pastoralContentAudiences.$inferSelect;
type MediaLink = typeof pastoralContentMedia.$inferSelect;
type Translation = typeof pastoralContentTranslations.$inferSelect;
type MinistryTag = typeof pastoralContentMinistryTags.$inferSelect;

export function toPastoralContentResponse(
  row: Content,
  audiences: Audience[] = [],
  media: MediaLink[] = [],
  extras: {
    translations?: Translation[];
    ministryTags?: MinistryTag[];
  } = {},
) {
  const sw = extras.translations?.find((t) => t.language === 'sw');
  return {
    id: row.id,
    contentType: row.contentType,
    title: row.title,
    summary: row.summary,
    body: row.body,
    bodyFormat: row.bodyFormat,
    scriptureReferences: (row.scriptureReferences as string[]) ?? [],
    reflectionQuestions: (row.reflectionQuestions as string[]) ?? [],
    prayerPoints: (row.prayerPoints as string[]) ?? [],
    verseText: row.verseText,
    bibleTranslation: row.bibleTranslation,
    speakerName: row.speakerName,
    sermonDate: row.sermonDate,
    authorLabel: row.authorLabel,
    estimatedReadMinutes: row.estimatedReadMinutes,
    durationSeconds: row.durationSeconds,
    coverMediaId: row.coverMediaId,
    textBackgroundId: row.textBackgroundId ?? null,
    categoryId: row.categoryId,
    seriesId: row.seriesId,
    organisationalUnitId: row.organisationalUnitId,
    authoringUnitId: row.authoringUnitId,
    eventId: row.eventId,
    venueId: row.venueId,
    editedAt: row.editedAt?.toISOString() ?? null,
    shareEnabled: row.shareEnabled,
    primaryLanguage: row.primaryLanguage,
    sourceKind: row.sourceKind,
    status: row.status,
    showInHome: row.showInHome,
    showInSpiritualGrowth: row.showInSpiritualGrowth,
    reactionsEnabled: row.reactionsEnabled,
    commentsEnabled: row.commentsEnabled,
    repliesEnabled: row.repliesEnabled,
    scheduledPublishAt: row.scheduledPublishAt?.toISOString() ?? null,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    unpublishedAt: row.unpublishedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    audiences: audiences.map((a) => ({
      id: a.id,
      audienceType: a.audienceType,
      organisationalUnitId: a.organisationalUnitId,
    })),
    media: media.map((m) => ({
      id: m.id,
      mediaAssetId: m.mediaAssetId,
      role: m.role,
      sortOrder: m.sortOrder,
      altText: m.altText,
      aspect: m.aspect,
      focal:
        m.focalX != null && m.focalY != null
          ? { x: Number(m.focalX), y: Number(m.focalY) }
          : null,
      posterMediaAssetId: m.posterMediaAssetId,
      external:
        m.externalProvider && m.externalId
          ? {
              provider: m.externalProvider,
              id: m.externalId,
              url: m.externalUrl,
            }
          : null,
    })),
    ministryTagIds: (extras.ministryTags ?? []).map(
      (t) => t.organisationalUnitId,
    ),
    translations: sw
      ? {
          sw: {
            title: sw.title,
            summary: sw.summary,
            body: sw.body,
            verseText: sw.verseText,
            prayerPoints: (sw.prayerPoints as string[]) ?? [],
            reflectionQuestions: (sw.reflectionQuestions as string[]) ?? [],
          },
        }
      : {},
  };
}
