import type { EquippedItem } from "@hype/contracts/tf2-steam";
import type { ownOutfitOf } from "@hype/tf-stage";

type Loadout = NonNullable<Parameters<typeof ownOutfitOf>[0]>;

/** One class's equipped TF2 items by loadout position, paint per team: what
 * `ownOutfitOf` reads the player's own look from. */
export function loadoutOf(items: readonly EquippedItem[]): Loadout {
	const loadout: Loadout = {};
	for (const item of items) {
		loadout[item.position] = {
			defindex: item.defindex,
			quality: item.quality,
			...(item.paint === undefined
				? {}
				: { paint: { blu: item.paintBlu ?? item.paint, red: item.paint } }),
			...(item.style === undefined ? {} : { style: item.style }),
			...(item.unusual === undefined ? {} : { effect: item.unusual }),
		};
	}
	return loadout;
}
