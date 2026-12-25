import type { NavChild } from "@/config/nav-types";

import { useI18n, useT } from "./provider";
import type { Translate } from "./translate";

interface Titled {
	children?: NavChild[];
	pages?: NavChild[];
	title: string;
}

/** A page of the menu, and every page under it, in another language. */
export function withTitles<T extends Titled>(page: T, t: Translate): T {
	const { children, pages } = page;
	return {
		...page,
		title: t(page.title),
		...(children
			? { children: children.map((child) => withTitles(child, t)) }
			: {}),
		...(pages ? { pages: pages.map((child) => withTitles(child, t)) } : {}),
	};
}

/** Gives a page of the menu its titles in the viewer's language. */
export function useNavTitles(): <T extends Titled>(page: T) => T {
	const { locale } = useI18n();
	const t = useT();
	return (page) => (locale === "en" ? page : withTitles(page, t));
}
