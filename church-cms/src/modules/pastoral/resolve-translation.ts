export type PastoralCopyFields = {
  title: string;
  summary: string | null;
  body: string | null;
  verseText: string | null;
  primaryLanguage: 'en' | 'sw' | string;
};

export type PastoralTranslationRow = {
  language: 'sw' | string;
  title: string;
  summary: string | null;
  body: string | null;
  verseText: string | null;
};

/**
 * Pick localized pastoral copy for a viewer locale.
 * Primary row fields are always the primaryLanguage; `sw` translations overlay when present.
 */
export function resolvePastoralLocalizedFields(
  primary: PastoralCopyFields,
  translation: PastoralTranslationRow | null | undefined,
  locale: 'en' | 'sw' | string,
): PastoralCopyFields & { resolvedLanguage: string } {
  if (
    locale === 'sw' &&
    translation &&
    translation.language === 'sw' &&
    translation.title.trim()
  ) {
    return {
      title: translation.title,
      summary: translation.summary ?? primary.summary,
      body: translation.body ?? primary.body,
      verseText: translation.verseText ?? primary.verseText,
      primaryLanguage: primary.primaryLanguage,
      resolvedLanguage: 'sw',
    };
  }

  return {
    title: primary.title,
    summary: primary.summary,
    body: primary.body,
    verseText: primary.verseText,
    primaryLanguage: primary.primaryLanguage,
    resolvedLanguage: primary.primaryLanguage || 'en',
  };
}
