import { isSiteLanguage, type SiteLanguage } from "@hype/contracts/languages";

/**
 * The languages a browser asks for, best first, without their region: "de"
 * for "de-AT". Takes the Accept-Language header.
 */
export function preferredLanguages(
	header: string | null | undefined
): string[] {
	const asked = (header ?? "")
		.split(",")
		.map((part) => {
			const [tag = "", ...options] = part.trim().toLowerCase().split(";");
			const weight = options
				.map((option) => option.trim())
				.find((option) => option.startsWith("q="));
			const q = weight ? Number(weight.slice(2)) : 1;
			return { code: tag.trim().split("-")[0] ?? "", q };
		})
		.filter(({ code, q }) => code !== "" && code !== "*" && q > 0)
		.toSorted((a, b) => b.q - a.q);
	return [...new Set(asked.map(({ code }) => code))];
}

export interface ResolvedLanguage {
	/** What the viewer picked; empty while the browser decides. */
	chosen: SiteLanguage | "";
	locale: SiteLanguage;
}

/**
 * The language of a page: the account's, else the one picked in this browser,
 * else the browser's first one that is `offered`, else English. A pick counts
 * while its language is `reviewed`: nobody gets a draft.
 */
export function resolveLanguage({
	account,
	browser,
	cookie,
	offered,
	reviewed,
}: {
	account?: string | null;
	/** The Accept-Language header. */
	browser?: string | null;
	cookie?: string | null;
	offered: readonly SiteLanguage[];
	reviewed: readonly SiteLanguage[];
}): ResolvedLanguage {
	const chosen =
		[account, cookie]
			.filter(isSiteLanguage)
			.find((code) => reviewed.includes(code)) ?? "";
	const guess = preferredLanguages(browser)
		.filter(isSiteLanguage)
		.find((code) => offered.includes(code));
	return { chosen, locale: chosen || (guess ?? "en") };
}
