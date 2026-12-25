// Crawlers that pose as a person run an old desktop Chrome (#2032). The website
// limits the pages they may open while signed out (apps/web/src/lib/crawl-limit),
// and the server leaves them out of the view counts (#2095).
// Zod-free: the website's proxy imports from here.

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
