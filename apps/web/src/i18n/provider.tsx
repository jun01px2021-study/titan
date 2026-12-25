"use client";

import type { SiteLanguage } from "@hype/contracts/languages";
import { createContext, type ReactNode, use } from "react";

import { type Messages, type Translate, translate } from "./translate";

export interface SiteI18n {
	/** What the viewer picked; empty while the browser decides. */
	chosen: SiteLanguage | "";
	/** The languages of the picker. */
	languages: readonly { code: SiteLanguage; name: string }[];
	locale: SiteLanguage;
	/** The strings the page came with; none in English. */
	messages: Messages;
}

const I18nContext = createContext<SiteI18n>({
	chosen: "",
	languages: [],
	locale: "en",
	messages: {},
});

export function I18nProvider({
	children,
	value,
}: {
	children: ReactNode;
	value: SiteI18n;
}) {
	return <I18nContext value={value}>{children}</I18nContext>;
}

/** Adds the strings of one part of the site to the ones above it. */
export function MoreMessages({
	children,
	messages,
}: {
	children: ReactNode;
	messages: Messages;
}) {
	const above = use(I18nContext);
	return (
		<I18nContext
			value={{ ...above, messages: { ...above.messages, ...messages } }}
		>
			{children}
		</I18nContext>
	);
}

/** The viewer's language, for a picker, a date or a `lang` attribute. */
export function useI18n() {
	const i18n = use(I18nContext);
	return {
		...i18n,
		/** For the element around translated text; the page itself is English. */
		lang: i18n.locale === "en" ? undefined : i18n.locale,
	};
}

/** Whether there is a language to pick: the pickers show only then. */
export const useHasLanguages = (): boolean =>
	use(I18nContext).languages.length > 1;

/**
 * Translates a text of the site. The English text is the key, and what shows
 * while a language has no translation for it.
 * @example
 * const t = useT();
 * t("Change avatar");
 * t("{title} pages", { title });
 */
export function useT(): Translate {
	const { messages } = use(I18nContext);
	return (text, values) => translate(messages, text, values);
}
