// A stored worn look (item ids from the game server) as what the 3D stage
// draws, and the names of what is worn. The models and names come from the
// class's item catalog, which the Loadout's TF2 builder uses too.
import type { HeadLook } from "@hype/contracts/bounty-head";
import type { WardrobeLoadout } from "@hype/contracts/wardrobe-catalog";
import { effectGroupOf } from "@hype/contracts/wardrobe-tf2";
import type { WornItem } from "@hype/contracts/worn-look";
import {
	type CatalogEntry,
	type ClassCatalog,
	catalogItem,
	entryFor,
	type MercSpec,
	toItems,
} from "@hype/tf-stage";

import { heldItems, wardrobeWorn } from "@/components/wardrobe/wardrobe-acts";

/** The style whose model the player wears, when the server sent none. */
function styleOf(entry: CatalogEntry, item: WornItem): number | undefined {
	if (item.style !== null) {
		return item.style;
	}
	const model = item.model?.toLowerCase();
	if (!model || model === entry.m?.toLowerCase()) {
		return;
	}
	const style = Object.entries(entry.st ?? {}).find(
		([, look]) => look.m?.toLowerCase() === model
	);
	return style ? Number(style[0]) : undefined;
}

/** The catalog entry of an item on the body; none for a held weapon. */
function wornEntry(
	catalog: ClassCatalog,
	item: WornItem
): CatalogEntry | undefined {
	const entry = catalogItem(catalog, item.def);
	return entry && (entry.s === "cosmetic" || entry.w) ? entry : undefined;
}

/**
 * The turn (radians) that has him face the visitor. The proud clip stands
 * turned to his right, and the stage's own rest view turns him further.
 */
const FRONT_YAW = 0.15;

/** The effect that burns over his head by his own hat. One on a weapon or a
 * taunt shows only with those. */
const hatEffect = (look: HeadLook): number | undefined =>
	look.items.find(
		({ effect }) => effect !== null && effectGroupOf(effect) === "hat"
	)?.effect ?? undefined;

/**
 * The figure: cosmetics and worn weapons on, hands free, arms crossed. In a
 * worn stance, taunt or animated avatar he does that instead, facing the way
 * the item's own preview does, with the weapon a TF2 pose is made for; a worn
 * unusual effect takes the hat's place.
 */
export function wornSpec(
	catalog: ClassCatalog,
	look: HeadLook,
	wardrobe?: WardrobeLoadout
): MercSpec {
	const { act, armed, unusual } = wardrobeWorn(wardrobe, look.class);
	const items = look.items.flatMap((item) => {
		const entry = wornEntry(catalog, item);
		if (!entry) {
			return [];
		}
		const dressed = entryFor(catalog, {
			defindex: item.def,
			style: styleOf(entry, item),
		});
		return toItems(dressed ?? entry, item.paint ?? undefined);
	});
	return {
		cls: look.class,
		// An item with no model and no body group changes nothing.
		items: [
			...items.filter(
				(item) => item.model || Object.keys(item.bodygroups ?? {}).length > 0
			),
			...(armed ? heldItems(catalog, look.class, armed) : []),
		],
		pose: "proud",
		team: look.team,
		unusual: unusual ?? hatEffect(look),
		...(act ? { act } : { yaw: FRONT_YAW }),
	};
}

/** The head alone, with what is worn on it: a bounty trophy (#52). */
export const headSpec = (catalog: ClassCatalog, look: HeadLook): MercSpec => ({
	...wornSpec(catalog, look),
	view: "head",
});

/** Names of what is worn, as TF2 shows them; unknown items are left out. */
export function wornNames(
	catalog: ClassCatalog,
	look: Pick<HeadLook, "items">
): string[] {
	const names = look.items.flatMap((item) => wornEntry(catalog, item)?.n ?? []);
	return [...new Set(names)];
}
