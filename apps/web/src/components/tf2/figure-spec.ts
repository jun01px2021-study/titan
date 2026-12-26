// What the 3D stage draws for a TF2 item in the item viewer (#2037). Apart
// from worn-figure.ts, which every tile brings. No React here.

import {
	type CatalogEntry,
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

/** The body groups of a class that are on his head. */
const HEAD_GROUPS = ["hat", "head", "headphones"];

/** Whether an item, or a style of it, sets what is on his head: TF2 names no
 * region for some hats (The Horrible Horns). */
const setsHead = ({ b, st = {} }: CatalogEntry): boolean =>
	[b, ...Object.values(st).map((style) => style.b)].some((groups = {}) =>
		HEAD_GROUPS.some((group) => group in groups)
	);

/** Whether the item is on the head or the face: the view goes in on it. */
export function onHead(
	catalog: ClassCatalog,
	{ pick, slot }: WornFigure
): boolean {
	const entry = catalogItem(catalog, pick.defindex);
	if (slot !== "cosmetic" || !entry) {
		return false;
	}
	return entry.r
		? entry.r.some((region) => ["face", "head"].includes(partOf(region)))
		: setsHead(entry);
}
