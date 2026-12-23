// Width of the resizable sidebar (components/sidebar.tsx): the limits, the
// clamp against the window and the saved value. Pure, so it is unit tested
// (sidebar-width.test.ts) apart from the drag and key handling.

export const SIDEBAR_DEFAULT = 240;
/** The narrowest: "Installations" with an arrow (#849) still fits on its line. */
export const SIDEBAR_MIN = 224;
export const SIDEBAR_MAX = 420;
/** The sidebar never takes more than this share of the window. */
export const SIDEBAR_MAX_SHARE = 0.4;

/**
 * Under this window width the sidebar is a rail of icons (issue #736), the
 * same line where menus turn into drawers (`useIsMobile` in @hype/ui).
 */
export const SIDEBAR_RAIL_BELOW = 768;
/** The rail's width: the icons and the round PLAY, nothing else. */
export const SIDEBAR_RAIL = 72;

const STORAGE_KEY = "sidebar-width";

/** Whether a window `windowWidth` px wide shows the sidebar as a rail. */
export const isRailWindow = (windowWidth: number): boolean =>
	windowWidth < SIDEBAR_RAIL_BELOW;

/** The widest the sidebar may be in a window `windowWidth` px wide. */
export function sidebarMaxFor(windowWidth: number): number {
	const share = Math.floor(windowWidth * SIDEBAR_MAX_SHARE);
	return Math.max(SIDEBAR_MIN, Math.min(SIDEBAR_MAX, share));
}

/** `width` held to the limits for this window, in whole pixels. */
export function clampSidebarWidth(width: number, windowWidth: number): number {
	if (!Number.isFinite(width)) {
		return Math.min(SIDEBAR_DEFAULT, sidebarMaxFor(windowWidth));
	}
	const max = sidebarMaxFor(windowWidth);
	return Math.round(Math.min(max, Math.max(SIDEBAR_MIN, width)));
}

/** The saved width, or the default when nothing valid is saved. */
export function readSidebarWidth(storage: Pick<Storage, "getItem">): number {
	try {
		const saved = Number.parseInt(storage.getItem(STORAGE_KEY) ?? "", 10);
		return Number.isFinite(saved) && saved > 0 ? saved : SIDEBAR_DEFAULT;
	} catch {
		return SIDEBAR_DEFAULT;
	}
}

/** Saves the width; the default is stored as no value at all. */
export function writeSidebarWidth(
	storage: Pick<Storage, "removeItem" | "setItem">,
	width: number
): void {
	try {
		if (width === SIDEBAR_DEFAULT) {
			storage.removeItem(STORAGE_KEY);
		} else {
			storage.setItem(STORAGE_KEY, String(width));
		}
	} catch {
		// Storage unavailable: the width lasts for this session only.
	}
}
