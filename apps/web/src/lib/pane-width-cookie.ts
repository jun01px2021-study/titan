// The width a player dragged a pane to: one cookie for each pane, so the
// server's first HTML already has the width and the page does not jump after
// load. Pure; the hook is hooks/pane-width-store.ts.
import { type PaneLimits, parsePaneWidth } from "@hype/ui/lib/resize";

import { NAV_COOKIE_MAX_AGE } from "@/lib/nav-layout";

export interface PaneWidthCookie {
	/** The width in the cookie's value, or null for the page's own width. */
	parse: (value: string | undefined) => number | null;
	/** The width in `document.cookie`. */
	widthIn: (cookies: string) => number | null;
	/** What to write to `document.cookie`; the default width is no cookie. */
	write: (width: number | null) => string;
}

export function paneWidthCookie(
	name: string,
	limits: PaneLimits
): PaneWidthCookie {
	const start = `${name}=`;
	const parse = (value: string | undefined) => parsePaneWidth(value, limits);
	return {
		parse,
		widthIn: (cookies) => {
			const pair = cookies
				.split(";")
				.map((part) => part.trim())
				.find((part) => part.startsWith(start));
			return parse(pair?.slice(start.length));
		},
		write: (width) =>
			`${start}${width ?? ""}; path=/; max-age=${width === null ? 0 : NAV_COOKIE_MAX_AGE}; samesite=lax`,
	};
}
