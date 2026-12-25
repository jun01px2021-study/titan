// Pure helpers of the flair wrappers (no React, no DOM): which art to draw for
// a loadout, the class names of each item, and the viewer rule of "Show other
// players' flair". Tested in flair-model.test.ts.
import {
	cleanLoadout,
	type FlairKind,
	type FlairLoadout,
	findFlairItem,
	isEmptyLoadout,
	wearFlair,
} from "@hype/contracts/flair-catalog";
import { flairSlug, wornDesign, wornTheme } from "@hype/contracts/flair-worn";

import { safeSteamId } from "./flair-owner";

// What each slot shows is the same rule on the server (flair-worn.ts).
export {
	flairSlug,
	wornDesign,
	wornId,
	wornTheme,
} from "@hype/contracts/flair-worn";
// The owner attribute and the viewer rule live in flair-owner.ts (no catalog
// import), so the root layout's <FlairViewerStyle> stays light.
export { othersOffRule, ownerAttr, safeSteamId } from "./flair-owner";

/**
 * Where a wrapper is drawn. An avatar plays in both (#1996), with small shared
 * films in a list; a name or nameplate in a list moves only on hover.
 */
export type FlairContext = "list" | "profile";

/** A loadout from an API row, cleaned; null when nothing is worn. */
export function wornFlair(
	raw: FlairLoadout | null | undefined
): FlairLoadout | null {
	const loadout = cleanLoadout(raw);
	return isEmptyLoadout(loadout) ? null : loadout;
}

/** True when a theme dresses the profile: one of the shop's or their own. */
export const isThemed = (loadout: FlairLoadout | null | undefined): boolean =>
	wornTheme(loadout) !== undefined || wornDesign(loadout) !== undefined;

/** True when the item in that slot animates. */
export const isAnimated = (id: string | undefined): boolean =>
	Boolean(id && findFlairItem(id)?.animated);

/** Class of a name style on the name text ("" when none). */
export function nameStyleClass(id: string | undefined): string {
	if (!id) {
		return "";
	}
	return `flair-name flair-name--${flairSlug(id)}${isAnimated(id) ? " flair-anim" : ""}`;
}

/** Class of a nameplate strip ("" when none). */
export function nameplateClass(id: string | undefined): string {
	if (!id) {
		return "";
	}
	return `flair-plate flair-plate--${flairSlug(id)}${isAnimated(id) ? " flair-anim" : ""}`;
}

/** Class of a profile banner layer ("" when none). */
export function bannerClass(id: string | undefined): string {
	if (!id) {
		return "";
	}
	return `flair-banner flair-banner--${flairSlug(id)}${isAnimated(id) ? " flair-anim" : ""}`;
}

/** Whether flair of `owner` is drawn for `viewer` (same rule as the CSS). */
export function drawsFlair(
	owner: string | null | undefined,
	viewer: string | null | undefined,
	showOthers: boolean
): boolean {
	if (showOthers) {
		return true;
	}
	const me = safeSteamId(viewer);
	return me !== "" && me === safeSteamId(owner);
}

/**
 * The loadout the Settings preview shows while a tile is hovered or focused:
 * the worn loadout after that one change (null takes it off).
 */
export function tryOn(
	equipped: FlairLoadout,
	trying: { kind: FlairKind; id: string | null } | undefined
): FlairLoadout {
	if (!trying) {
		return equipped;
	}
	return wearFlair(equipped, trying.kind, trying.id);
}
