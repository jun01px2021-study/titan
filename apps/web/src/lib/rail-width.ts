// How wide the player dragged the sidebar (#1820), on the site and in the
// staff console: one cookie (lib/pane-width-cookie.ts), read by both layouts.
// The width is the open rail's without its gap to the screen edge
// (`--rail-pad`, src/rail.css), which depends on the window.
import { type PaneLimits, paneWidthCss } from "@hype/ui/lib/resize";

import { paneWidthCookie } from "@/lib/pane-width-cookie";

export const RAIL_WIDTH_COOKIE = "titan-rail-width";

/** The open rail until it is dragged: 17rem, as in src/rail.css. */
export const RAIL_DEFAULT = 272;

/**
 * At its narrowest the longest page names still read, and at its widest it
 * leaves an upright iPad more than half of the screen for the page.
 */
export const RAIL_LIMITS: PaneLimits = { max: 400, min: 208, share: 0.4 };

export const railWidth = paneWidthCookie(RAIL_WIDTH_COOKIE, RAIL_LIMITS);

/** The chosen width as `--rail-chosen`: a share of the window at most. */
export const railWidthCss = (width: number): string =>
	paneWidthCss(width, RAIL_LIMITS, "vw");

/** A width under the narrowest is the icon column (`ResizeBounds.closed`). */
export const isRailClosed = (width: number): boolean => width < RAIL_LIMITS.min;
