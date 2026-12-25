// The translations, one folder a language and one file an area. Only the
// server reads them: a page gets the strings of its viewer's language, and
// English needs none. Never import this in the browser.
import {
	LANGUAGE_CODES,
	REVIEWED_LANGUAGES,
	type SiteLanguage,
} from "@hype/contracts/languages";

import { BIRTHDAY_MESSAGES } from "./english-birthday";
import { NAV_MESSAGES } from "./english-nav";
import { SETTINGS_MESSAGES } from "./english-settings";
import deBirthday from "./messages/de/birthday.json";
import deNav from "./messages/de/nav.json";
import deSettings from "./messages/de/settings.json";
import plBirthday from "./messages/pl/birthday.json";
import plNav from "./messages/pl/nav.json";
import plSettings from "./messages/pl/settings.json";
import type { Messages } from "./translate";

/**
 * A part of the site with its own file: the birthday banner, the menus, the
 * settings pages.
 */
export type Area = "birthday" | "nav" | "settings";

/** Every English text, by area. */
export const ENGLISH: Readonly<Record<Area, readonly string[]>> = {
	birthday: BIRTHDAY_MESSAGES,
	nav: NAV_MESSAGES,
	settings: SETTINGS_MESSAGES,
};

export type Catalogue = Readonly<Record<Area, Messages>>;

/**
 * German and Polish are drafts a machine wrote. They wait for a native
 * speaker: REVIEWED_LANGUAGES in @hype/contracts/languages keeps them hidden.
 */
export const CATALOGUES: Readonly<
	Record<Exclude<SiteLanguage, "en">, Catalogue>
> = {
	de: { birthday: deBirthday, nav: deNav, settings: deSettings },
	pl: { birthday: plBirthday, nav: plNav, settings: plSettings },
};

const NONE: Messages = {};

/** The strings of one area; none for English, which is in the code. */
export const messagesOf = (language: SiteLanguage, area: Area): Messages =>
	language === "en" ? NONE : CATALOGUES[language][area];

/** The English texts a catalogue has no translation for. */
export const missingIn = (catalogue: Catalogue): string[] =>
	(Object.keys(ENGLISH) as Area[]).flatMap((area) =>
		ENGLISH[area].filter((text) => !catalogue[area][text])
	);

/**
 * A language is offered while this much of it is translated, so a few new
 * texts in the code don't take it away. They show in English until then.
 */
const ENOUGH = 0.9;

const isTranslated = (catalogue: Catalogue): boolean => {
	const texts = Object.values(ENGLISH).flat().length;
	return missingIn(catalogue).length <= texts * (1 - ENOUGH);
};

/** The languages players get: English, and the `reviewed` ones that are ready. */
export const offeredOf = (
	reviewed: readonly SiteLanguage[]
): readonly SiteLanguage[] =>
	LANGUAGE_CODES.filter(
		(code) =>
			code === "en" ||
			(reviewed.includes(code) && isTranslated(CATALOGUES[code]))
	);

export const OFFERED_LANGUAGES = offeredOf(REVIEWED_LANGUAGES);
