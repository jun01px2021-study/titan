// How fast a crawler may open pages (src/proxy.ts). On 23 December 2026 one
// crawler opened 7 pages a second and was 70% of every page the site built;
// game rewards waited behind it (#1467). Crawlers that name themselves are
// limited, each on its own budget. Players, link previews (Discord, Steam,
// Slack), uptime checks and the game are never slowed down.
//
// One crawler does not name itself (#2032). On 25 December 2026 "Chrome 145",
// ten months old, opened 221,615 pages from 33,624 addresses: 45% of all
// pages, up to 2,000 in a minute, and the API answered late in those minutes.
// The versions next to it opened 175 and 600. So signed-out visits from an old
// desktop Chrome share one budget per version. Somebody who is signed in is
// never limited, and /login always opens.

/** Pages a crawler may open per second, over time. */
export const CRAWL_PAGES_PER_SECOND = 1;
/** Pages it may open at once after a pause. */
export const CRAWL_BURST = 10;
/** `Retry-After` of a refused page, in seconds. */
export const CRAWL_RETRY_SECONDS = 30;

/** Told apart by name up to this many; the rest share one budget. */
const MAX_CRAWLERS = 200;
const REPORT_EVERY_MS = 10 * 60_000;

/** The word a crawler names itself with: "ClaudeBot", "bingbot", "Baiduspider". */
const CRAWLER_NAME = /[a-z-]{0,40}(?:bot|crawler|spider)\b/;
/** One visit per shared link or check, not a crawl; Cubot makes phones. */
const NOT_A_CRAWL =
	/cubot|discordbot|twitterbot|slackbot|telegrambot|linkedinbot|redditbot|facebook|whatsapp|steam|uptime|statuscake|pingdom/;

/** The crawler's own name in lower case, null for everybody else. */
export function crawlerName(agent: string | null | undefined): string | null {
	const lower = agent?.toLowerCase() ?? "";
	if (NOT_A_CRAWL.test(lower)) {
		return null;
	}
	return CRAWLER_NAME.exec(lower)?.[0] ?? null;
}

/**
 * Chrome updates itself, so people are on the newest few versions (159 in
 * December 2026). Raise this when a newer version is left to crawlers.
 */
export const OLD_CHROME_BEFORE = 150;

/**
 * Plain desktop Chrome: the version, then Safari as the last word. Edge, Opera,
 * phones, Electron apps and HeadlessChrome all look different.
 */
const DESKTOP_CHROME = /\bchrome\/(\d{1,4})\.[\d.]+ safari\/[\d.]+$/;
/** The browser inside Steam and the game is old on purpose. */
const VALVE = /valve|steam/;

/** "chrome 145" for an old desktop Chrome, null for everybody else. */
export function oldChromeName(agent: string | null | undefined): string | null {
	const lower = agent?.toLowerCase().trim() ?? "";
	const version = DESKTOP_CHROME.exec(lower)?.[1];
	return version && Number(version) < OLD_CHROME_BEFORE && !VALVE.test(lower)
		? `chrome ${Number(version)}`
		: null;
}

/** What the limit has to know about a visit besides its browser. */
export interface CrawlVisit {
	pathname: string;
	signedIn: boolean;
}

/** The pages of a sign-in, the launcher's included. */
const SIGN_IN = /^\/(?:login|connect)(?:\/|$)/;

/** Signed out on an old Chrome, and not on the way to sign in. */
export const isOldChromeGuest = (
	agent: string | null | undefined,
	{ pathname, signedIn }: CrawlVisit
): boolean =>
	!(signedIn || SIGN_IN.test(pathname)) && oldChromeName(agent) !== null;

interface Budget {
	at: number;
	refused: number;
	reportedAt: number;
	tokens: number;
}

/**
 * One limiter per web process. `refuses(agent)` is true when this page must
 * answer 429. Refused pages are reported once in ten minutes per crawler.
 */
export function createCrawlLimit(
	report: (line: string) => void = () => undefined,
	now: () => number = Date.now
) {
	const budgets = new Map<string, Budget>();
	const budgetOf = (name: string, at: number): Budget => {
		const key =
			budgets.has(name) || budgets.size < MAX_CRAWLERS ? name : "others";
		let budget = budgets.get(key);
		if (!budget) {
			budget = { at, refused: 0, reportedAt: 0, tokens: CRAWL_BURST };
			budgets.set(key, budget);
		}
		return budget;
	};
	return {
		refuses(agent: string | null | undefined, visit?: CrawlVisit): boolean {
			const name =
				crawlerName(agent) ??
				(visit && isOldChromeGuest(agent, visit) ? oldChromeName(agent) : null);
			if (!name) {
				return false;
			}
			const at = now();
			const budget = budgetOf(name, at);
			const earned = ((at - budget.at) / 1000) * CRAWL_PAGES_PER_SECOND;
			budget.tokens = Math.min(CRAWL_BURST, budget.tokens + earned);
			budget.at = at;
			if (budget.tokens >= 1) {
				budget.tokens -= 1;
				return false;
			}
			budget.refused += 1;
			if (at - budget.reportedAt >= REPORT_EVERY_MS) {
				report(`[crawl] ${name}: ${budget.refused} pages refused (429)`);
				budget.reportedAt = at;
				budget.refused = 0;
			}
			return true;
		},
	};
}
