// What the 3D stage draws for a TF2 item in the item viewer (#2037). Apart
// from worn-figure.ts, which every tile brings. No React here.

import {
	type ClassCatalog,
	catalogItem,
	type MercSpec,
	outfitFor,
} from "@hype/tf-stage";

import { partOf } from "./pool-filters";
import { propItem } from "./taunt-prop-item";
import type { WornFigure } from "./worn-figure";

/** The merc with a weapon in hand, or a cosmetic on. A cosmetic is shown with
 * the melee weapon: a rocket launcher on the shoulder hides half of a hat. */
export function figureSpec(
	catalog: ClassCatalog,
	{ cls, pick, slot, team }: WornFigure
): MercSpec {
	const held = slot === "cosmetic" ? "melee" : slot;
	const outfit = outfitFor(catalog, [pick], held);
	return {
		cls,
		items: outfit.items,
		pose: outfit.pose ?? "idle",
		team,
		unusual: pick.unusual,
	};
}

/** The merc playing a taunt, by its clip (useTauntClip), with its prop. */
export const tauntSpec = (
	{ cls, pick, prop, team }: WornFigure,
	clip: string
): MercSpec => ({
	act: { clip, taunt: true },
	cls,
	items: prop ? [propItem(cls, pick.defindex)] : [],
	pose: "idle",
	team,
	unusual: pick.unusual,
});

/** Whether the item is on the head or the face: the view goes in on it. */
export const onHead = (
	catalog: ClassCatalog,
	{ pick, slot }: WornFigure
): boolean =>
	slot === "cosmetic" &&
	(catalogItem(catalog, pick.defindex)?.r ?? []).some((region) =>
		["face", "head"].includes(partOf(region))
	);
