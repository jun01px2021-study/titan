// A robot of the Mission Maker as the shared 3D stage draws it (#1961): its
// robot model at its size, its weapon and its cosmetics, and in words what
// the stage cannot show.

import type { TfClass } from "@hype/contracts/tf2-creations/common";
import {
	type ClassCatalog,
	type ItemPick,
	type MercSpec,
	outfitFor,
	robotSpec,
} from "@hype/tf-stage";

import { customModelOf, isHuman, lookOf, stagePaint } from "./cosmetics";
import { itemKey, type NamedItem, namedItem } from "./item-names";
import { type RobotPreview, weaponSlotOf } from "./robot-preview";
import { stockWeaponIndex } from "./stock-weapons";

/** The class whose robot model stands for it; null when there is none. */
export const modelClass = ({
	cls,
	face,
}: Pick<RobotPreview, "cls" | "face">): TfClass | null =>
	face.look === "buster" ? null : cls;

interface GivenItem {
	found: NamedItem | undefined;
	name: string;
}

/** What it is given, once each. The game keeps the last weapon of a slot and
 * the stage the first, so the last comes first. */
const givenItems = (
	catalog: ClassCatalog,
	{ full }: Pick<RobotPreview, "full">
): GivenItem[] => {
	const names = new Map(
		full.items
			.filter((name) => name.trim())
			.map((name) => [itemKey(name), name.trim()])
	);
	return [...names.values()]
		.reverse()
		.map((name) => ({ found: namedItem(catalog, name), name }));
};

export function robotMerc(
	catalog: ClassCatalog,
	cls: TfClass,
	preview: Pick<RobotPreview, "face" | "full" | "size">
): MercSpec {
	const { face, full, size } = preview;
	const given = givenItems(catalog, preview).flatMap(({ found, name }) =>
		found ? [{ ...found, look: lookOf(full.itemAttributes, name) }] : []
	);
	const picks = given.map(
		({ defindex, look: { paint, style } }): ItemPick => ({
			defindex,
			...(paint === undefined ? {} : { paint: stagePaint(paint) }),
			...(style === undefined ? {} : { style }),
		})
	);
	const { items, pose = "idle" } = outfitFor(
		catalog,
		picks,
		weaponSlotOf(full)
	);
	// The stage plays one effect, over the head.
	const effect = given.find(
		({ entry, look }) => entry.s === "cosmetic" && look.effect
	)?.look.effect;
	const worn = {
		cls,
		items,
		pose,
		...(effect === undefined ? {} : { unusual: effect }),
	};
	return isHuman(full.extra)
		? { ...worn, team: "blu" }
		: robotSpec({ ...worn, giant: face.giant, scale: size });
}

/** The robots with a hat built into their model, which no item takes off. */
const HATTED: ReadonlySet<TfClass> = new Set([
	"engineer",
	"scout",
	"sniper",
	"soldier",
]);

const listed = (names: readonly string[]) => names.join(", ");

/** What the picture of a robot leaves out, in plain words. */
export function robotNotes(
	/** Null while the class's item list loads, or without a class. */
	catalog: ClassCatalog | null,
	preview: Pick<RobotPreview, "cls" | "face" | "full" | "size">
): string[] {
	const { face, full, size } = preview;
	if (face.look === "buster") {
		return ["There is no 3D model of the Sentry Buster here."];
	}
	const cls = modelClass(preview);
	if (!cls) {
		return [];
	}
	const given = catalog ? givenItems(catalog, preview) : [];
	const strange = given.filter(
		({ found, name }) => !found && stockWeaponIndex(name) === null
	);
	const flat = given.filter(({ found }) => found?.entry.nm);
	const glowing = given.filter(
		({ found, name }) =>
			found?.entry.s === "cosmetic" &&
			lookOf(full.itemAttributes, name).effect !== undefined
	);
	const overOwnHat =
		HATTED.has(cls) &&
		!isHuman(full.extra) &&
		given.some(({ found }) => found?.entry.r?.includes("hat"));
	return [
		...(customModelOf(full.extra)
			? ["Its custom model can't be previewed. This is its class's own."]
			: []),
		...(isHuman(full.extra) && size !== 1
			? ["It uses the player model, shown at normal size."]
			: []),
		...(strange.length > 0
			? [
					`Not shown, as TF2 has no such item for its class: ${listed(strange.map(({ name }) => name).reverse())}.`,
				]
			: []),
		...(flat.length > 0
			? [
					`Not shown, as there is no 3D model of it here: ${listed(flat.map(({ found, name }) => found?.entry.n ?? name).reverse())}.`,
				]
			: []),
		...(overOwnHat
			? [
					"This robot's own hat is part of its model, so it stays on and can cover the one it wears.",
				]
			: []),
		...(glowing.length > 1
			? ["The 3D robot shows the Unusual effect of its first hat only."]
			: []),
	];
}
