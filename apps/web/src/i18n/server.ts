// The viewer's language on the server. Only server components import this.
import { LANGUAGE_NAMES, REVIEWED_LANGUAGES } from "@hype/contracts/languages";
import { cookies, headers } from "next/headers";
import { cache } from "react";

import { getMe } from "@/lib/session";

import { type Area, messagesOf, OFFERED_LANGUAGES } from "./catalogues";
import { LANGUAGE_COOKIE } from "./cookie";
import type { SiteI18n } from "./provider";
import { type ResolvedLanguage, resolveLanguage } from "./resolve";
import { type Messages, type Translate, translate } from "./translate";

/** The language saved on the account; none signed out or without the API. */
async function accountLanguage(): Promise<string | null | undefined> {
	try {
		return (await getMe())?.language;
	} catch {
		return null;
	}
}

const viewerLanguage = cache(async (): Promise<ResolvedLanguage> => {
	const [account, cookieStore, headerStore] = await Promise.all([
		accountLanguage(),
		cookies(),
		headers(),
	]);
	return resolveLanguage({
		account,
		browser: headerStore.get("accept-language"),
		cookie: cookieStore.get(LANGUAGE_COOKIE)?.value,
		offered: OFFERED_LANGUAGES,
		reviewed: REVIEWED_LANGUAGES,
	});
});

/** What every page starts from: the language and the strings of the menus. */
export async function siteI18n(): Promise<SiteI18n> {
	const { chosen, locale } = await viewerLanguage();
	// A picked language stays in the list when its catalogue falls behind.
	const codes =
		chosen && !OFFERED_LANGUAGES.includes(chosen)
			? [...OFFERED_LANGUAGES, chosen]
			: OFFERED_LANGUAGES;
	return {
		chosen,
		languages: codes.map((code) => ({ code, name: LANGUAGE_NAMES[code] })),
		locale,
		messages: messagesOf(locale, "nav"),
	};
}

/** The strings of one part of the site, for `MoreMessages`. */
export async function messagesFor(area: Area): Promise<Messages> {
	return messagesOf((await viewerLanguage()).locale, area);
}

/** `useT` for server components: the texts of the menus. */
export async function getT(): Promise<Translate> {
	const messages = await messagesFor("nav");
	return (text, values) => translate(messages, text, values);
}
