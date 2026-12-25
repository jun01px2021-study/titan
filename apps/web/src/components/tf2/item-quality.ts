// The TF2 quality of a picked item (#1886): any item can be worn in any of
// them on our servers. An item with no quality picked is what it always was: a
// Unique, or an Unusual once it has an effect.

import {
	KILLSTREAK_TIERS,
	QUALITIES,
	QUALITY_IDS,
	type Quality,
} from "@hype/contracts/tf2-trading/item-spec";
import {
	QUALITY_COLOR,
	QUALITY_NAMES,
	specDisplayName,
} from "@hype/contracts/tf2-trading/naming";
import type { PickOption } from "@hype/ui/components/option-select";

import type { KitItem } from "./loadout-kit";

type Worn = Pick<KitItem, "quality" | "unusual">;

/** The order they are offered in: the ones players know first. */
const ORDER = [
	"normal",
	"unique",
	"vintage",
	"genuine",
	"strange",
	"unusual",
	"haunted",
	"collectors",
	"decorated",
	"community",
	"selfmade",
	"valve",
] as const satisfies readonly Quality[];

export const ITEM_QUALITIES: readonly PickOption<Quality>[] = ORDER.map(
	(value) => ({
		// TF2 calls it "Decorated Weapon", and hats can have it here too.
		label: value === "decorated" ? "Decorated" : QUALITY_NAMES[value],
		mark: { color: QUALITY_COLOR[value] },
		value,
	})
);

/** The quality an item has when none is picked. */
const ownQuality = ({ unusual }: Worn): Quality =>
	unusual === undefined ? "unique" : "unusual";

/** The quality an item is worn in. */
export const wornQuality = (item: Worn): Quality =>
	item.quality ?? ownQuality(item);

/** The colour TF2 gives an item of that quality. */
export const wornTone = (item: Worn): string =>
	QUALITY_COLOR[wornQuality(item)];

/** The item in another quality. The one it has anyway is not kept, so it
 * stays the item it was, in saves and in links. Strange Parts stay only on a
 * Strange one. */
export function withQuality(item: KitItem, quality: Quality): KitItem {
	const { parts, quality: _before, ...bare } = item;
	if (quality === ownQuality(item)) {
		return bare;
	}
	return quality === "strange" && parts
		? { ...bare, parts, quality }
		: { ...bare, quality };
}

/** The quality with this TF2 number, as links write it. */
export const qualityById = (id: number): Quality | undefined =>
	QUALITIES.find((quality) => QUALITY_IDS[quality] === id);

/** A picked item's name with its quality, as TF2 writes it: "Strange Night
 * Owl Scattergun". `name` is its catalog name. */
export function wornName(
	{ defindex, quality, skin }: KitItem,
	name: string,
	skinName?: string
): string {
	if (quality === undefined) {
		return skinName ? `${skinName} ${name}` : name;
	}
	return specDisplayName(
		{ defindex, quality, skin },
		name,
		undefined,
		skinName
	);
}

/** The full name on its card (#1909): "Unusual Professional Killstreak
 * Australium Rocket Launcher". `name` is its catalog name, gold or not; the
 * card says which effect it has on a line of its own. */
export function cardName(
	item: KitItem,
	name: string,
	skinName?: string
): string {
	return specDisplayName(
		{
			defindex: item.defindex,
			festivized: item.festive,
			killstreak: KILLSTREAK_TIERS.find((tier) => tier === item.killstreak),
			quality: wornQuality(item),
		},
		name,
		undefined,
		skinName
	);
}
