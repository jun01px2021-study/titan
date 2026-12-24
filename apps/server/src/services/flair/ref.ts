// Equipped flair on every player reference. The ids are stored on the Profile
// (`flair`), so the batched profile reads of the player ref builders
// (core/user-cards.ts, social/authors.ts, stats/player-ref.ts) get them with
// the same query: add `FLAIR_PROFILE_FIELD` to the projection and map the row
// through `flairRefOf`. No extra query per row. Load `plusUntil` with it: a
// member's own theme (#1783), nameplate, avatar frame and name style (#1630)
// show only while their Titan+ runs. Load `UNUSUAL_PROFILE_FIELD` too: the
// worn Unusual effect is the Wardrobe's, and goes on the avatar with the flair
// (#1897).
import {
	cleanLoadout,
	type FlairLoadout,
	isEmptyLoadout,
} from "@hype/contracts/flair-catalog";
import { isOwnPieceId, PIECE_KINDS } from "@hype/contracts/flair-piece-id";
import { OWN_SITE_THEME_ITEM } from "@hype/contracts/site-themes";
import { OWN_THEME_ID } from "@hype/contracts/theme-look";
import { cleanWardrobe } from "@hype/contracts/wardrobe-catalog";

import { isPlusActive } from "../core/badges";

/** Profile field holding the equipped ids (add it to player projections). */
export const FLAIR_PROFILE_FIELD = "flair";

/** Profile field with the worn Unusual effect (it goes next to the flair). */
export const UNUSUAL_PROFILE_FIELD = "wardrobe.unusual";

/** What a profile row must have loaded for its flair. */
export interface FlairRow {
	flair?: unknown;
	plusUntil?: Date | null;
	wardrobe?: unknown;
}

/**
 * What the player wears now, cleaned. A member's own designs are left out when
 * their Titan+ ended. They stay stored, so they are back on renewal; until then
 * the pieces worn before an own theme show, and the slot of an own piece or of
 * an own design on the website (#1947) is empty.
 */
export function wornFlair(
	profile: FlairRow | null | undefined,
	now: Date = new Date()
): FlairLoadout {
	const loadout = cleanLoadout(profile?.flair);
	const own = PIECE_KINDS.filter((kind) => isOwnPieceId(loadout[kind]));
	const ownTheme = loadout.theme === OWN_THEME_ID;
	const ownSite = loadout.siteTheme === OWN_SITE_THEME_ITEM;
	if (
		!(ownTheme || ownSite || own.length > 0) ||
		isPlusActive(profile?.plusUntil, now)
	) {
		return loadout;
	}
	return cleanLoadout({
		...loadout,
		...Object.fromEntries(own.map((kind) => [kind, undefined])),
		...(ownTheme && { theme: undefined }),
		...(ownSite && { siteTheme: undefined }),
	});
}

/** The worn flair with the Unusual effect of the Wardrobe (#1897). */
export function wornLook(
	profile: FlairRow | null | undefined,
	now: Date = new Date()
): FlairLoadout {
	const { unusual: _, ...flair } = wornFlair(profile, now);
	const { unusual } = cleanWardrobe(profile?.wardrobe);
	return unusual ? { ...flair, unusual } : flair;
}

/**
 * Public flair of a profile row: known ids of the right kind only, `null`
 * when nothing is worn (so rows without flair stay as small as before). A site
 * theme (#1784) is left out, with the design in it (#1947): it changes the
 * website of its wearer only.
 */
export function flairRefOf(
	profile: FlairRow | null | undefined
): FlairLoadout | null {
	const { siteOwn: _own, siteTheme: _, ...loadout } = wornLook(profile);
	return isEmptyLoadout(loadout) ? null : loadout;
}

/** The same for the player's own account: with the site theme they wear. */
export function ownFlairRefOf(
	profile: FlairRow | null | undefined
): FlairLoadout | null {
	const loadout = wornLook(profile);
	return loadout.siteTheme || !isEmptyLoadout(loadout) ? loadout : null;
}
