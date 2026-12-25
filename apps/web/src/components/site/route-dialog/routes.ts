// The pages that open over the page you are on (#2015). Each one has a page of
// its own in app/(site), for a refresh, a shared link and a new tab, and a twin
// in app/(site)/@modal that shows the same page in the dialog. Small on
// purpose: it is in the code of every page.

/** In this order: a fixed name comes before the `[id]` that would take it. */
export const DIALOG_ROUTES = [
	"/workshop/balance/new/[[...pick]]",
	"/workshop/balance/weapon/[list]/[id]",
	"/workshop/balance/[id]/edit",
	"/workshop/balance/[id]",
] as const;

export type DialogRoute = (typeof DIALOG_ROUTES)[number];

const REST = /\/\[\[\.{3}\w+\]\]/g;
const PARAM = /\[\w+\]/g;

const patternOf = (route: string) =>
	new RegExp(`^${route.replace(REST, "(?:/.+)?").replace(PARAM, "[^/]+")}$`);

const PATTERNS = DIALOG_ROUTES.map(
	(route) => [route, patternOf(route)] as const
);

/** The dialog an address opens in, or null for a page that stays a page. */
export const dialogRouteOf = (pathname: string): DialogRoute | null =>
	PATTERNS.find(([, pattern]) => pattern.test(pathname))?.[0] ?? null;

/** A page that is a form and nothing else. */
const FORM = /\/(?:new|edit)$|^\/workshop\/balance\/new\//;

/**
 * Whether `to` opens over the page you are on. Not over a form: once it is
 * sent, what it made is the next page, not a dialog over an old draft.
 * And not over itself: the page behind a dialog loads again as a page.
 */
export const opensOver = (behind: string, to: string): boolean =>
	to !== behind && dialogRouteOf(to) !== null && !FORM.test(behind);

const INTERCEPTED = "(.)";

/**
 * The address the @modal slot holds a page for, from its segments: "" while it
 * is empty. It keeps that page when you go on to a page it does not know.
 */
export const slotPath = (segments: readonly string[]): string =>
	segments.some((segment) => segment.startsWith(INTERCEPTED))
		? segments
				.map((segment) =>
					segment.startsWith(INTERCEPTED)
						? segment.slice(INTERCEPTED.length)
						: segment
				)
				.filter((segment) => !segment.startsWith("("))
				.map((segment) => `/${segment}`)
				.join("")
		: "";
