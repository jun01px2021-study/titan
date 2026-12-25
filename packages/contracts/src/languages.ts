/**
 * The languages the site has a catalogue for (apps/web/src/i18n, #223).
 * English is the text in the code and stands in for every missing string.
 */
export const LANGUAGE_CODES = ["en", "de", "pl"] as const;

export type SiteLanguage = (typeof LANGUAGE_CODES)[number];

/**
 * The languages a native speaker has read through and approved. Only these
 * reach players; the others are drafts, and nobody gets to see them. Add a
 * language here in the pull request that approves it (docs: Translations).
 */
export const REVIEWED_LANGUAGES: readonly SiteLanguage[] = ["en"];

/** Each language in its own words, as the picker shows it. */
export const LANGUAGE_NAMES: Record<SiteLanguage, string> = {
	de: "Deutsch",
	en: "English",
	pl: "Polski",
};

export const isSiteLanguage = (code: unknown): code is SiteLanguage =>
	LANGUAGE_CODES.some((known) => known === code);
