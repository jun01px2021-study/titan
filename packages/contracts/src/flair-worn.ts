// What a loadout shows in each slot: the item worn there, or the piece of the
// member's own design over it. One rule for the site, the launcher and the server (which
// draws a player's backdrop into the picture of their avatar, #1833). No zod.
import {
	type FlairKind,
	type FlairLoadout,
	findFlairItem,
	themeHides,
} from "./flair-catalog";
import { isThemeCover } from "./flair-themes";
import { OWN_THEME_ID, type OwnTheme } from "./theme-look";

/** The id worn in `kind`, if it is a known item of that kind. */
function knownId(
	loadout: FlairLoadout | null | undefined,
	kind: FlairKind
): string | undefined {
	const id = loadout?.[kind];
	return id && findFlairItem(id)?.kind === kind ? id : undefined;
}

/** The profile theme worn (#1616), if it is a known one. */
export const wornTheme = (
	loadout: FlairLoadout | null | undefined
): string | undefined => knownId(loadout, "theme");

/** The member's own design in the theme slot (#1783), if one is worn. */
export const wornDesign = (
	loadout: FlairLoadout | null | undefined
): OwnTheme | undefined =>
	loadout?.theme === OWN_THEME_ID ? loadout.own : undefined;

/**
 * The id drawn for `kind`: the item worn there. A profile theme shows no
 * worn effect, for the moving part of its own scene plays (theme-scene.tsx).
 * A member's own design names a piece for each kind, or shows none.
 */
export function wornId(
	loadout: FlairLoadout | null | undefined,
	kind: FlairKind
): string | undefined {
	const design = wornDesign(loadout);
	if (design && isThemeCover(kind) && themeHides(loadout, kind)) {
		return design.look.pieces[kind];
	}
	return wornTheme(loadout) && themeHides(loadout, kind)
		? undefined
		: knownId(loadout, kind);
}

/**
 * The id without its kind prefix ("frame-ember" -> "ember", "name-mono" ->
 * "mono"): the CSS modifier of an item and the name of its picture.
 */
export function flairSlug(id: string): string {
	const dash = id.indexOf("-");
	return dash === -1 ? id : id.slice(dash + 1);
}
