// A TF2 item as the item viewer shows it in 3D (#2037): on its class, with
// what this copy has on it. A tile asks for its figure while it is drawn, so
// an item the stage can't draw as it is has no Inspect button. No React here.

import {
	type CatalogEntry,
	type ClassCatalog,
	catalogItem,
	HELD_ORDER,
	hasPaint,
	type TeamId,
	type TfClass,
} from "@hype/tf-stage";

import type { KitItem } from "./loadout-kit";
import { hasPropModel } from "./taunt-prop-item";

export interface WornFigure {
	cls: TfClass;
	pick: KitItem;
	/** The taunt is played with a prop. */
	prop?: true;
	/** The catalog's slot of it: "primary", "cosmetic", "taunt". */
	slot: string;
	/** The team it is shown on; RED when left out. */
	team?: TeamId;
}

/** The slots a merc holds something of. The Spy's watches share a PDA's slot and
 * have no model: TF2 draws them in first person only. */
const HANDS: readonly string[] = [...HELD_ORDER, "building", "pda", "pda2"];

/** It has a model, or changes the body as the Gunslinger does the arm. */
const showsOn = ({ b = {}, m, nm }: CatalogEntry): boolean =>
	!nm && (Boolean(m) || Object.values(b).some((choice) => choice > 0));

function drawn(
	entry: CatalogEntry,
	{ defindex, festive, skin }: KitItem,
	cls: string
): boolean {
	if (entry.s === "taunt") {
		// Without its prop it is another taunt.
		return !entry.np || hasPropModel(entry, cls, defindex);
	}
	// The newest skins, and the lights of the newest weapons, come later.
	return (
		(skin === undefined || hasPaint(skin)) &&
		(!festive || Boolean(entry.l)) &&
		(entry.s === "cosmetic" || HANDS.includes(entry.s)) &&
		showsOn(entry)
	);
}

/** The figure of a picked or worn item of the catalog's class; undefined for
 * one that would not look as it does in game. */
export function wornFigure(
	catalog: ClassCatalog | null,
	pick: KitItem,
	team?: TeamId
): WornFigure | undefined {
	const entry = catalog ? catalogItem(catalog, pick.defindex) : undefined;
	return catalog && entry && drawn(entry, pick, catalog.class)
		? {
				cls: catalog.class as TfClass,
				pick,
				...(entry.np ? { prop: true as const } : {}),
				slot: entry.s,
				team,
			}
		: undefined;
}
