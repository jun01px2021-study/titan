// A TF2 item as the item viewer shows it in 3D (#2037): on its class, with
// what this copy has on it. A tile asks for its figure while it is drawn, so
// an item the stage can't draw as it is has no Inspect button. No React here.

import {
	type CatalogEntry,
	type ClassCatalog,
	catalogItem,
	HELD_ORDER,
	type TeamId,
	type TfClass,
} from "@hype/tf-stage";

import type { KitItem } from "./loadout-kit";

export interface WornFigure {
	cls: TfClass;
	pick: KitItem;
	/** The catalog's slot of it: "primary", "cosmetic", "taunt". */
	slot: string;
	/** The team it is shown on; RED when left out. */
	team?: TeamId;
}

/** The slots a merc holds something of; a watch or a PDA is not drawn. */
const HANDS: readonly string[] = [...HELD_ORDER, "building"];

/** It has a model, or changes the body as the Gunslinger does the arm. */
const showsOn = ({ b = {}, m, nm }: CatalogEntry): boolean =>
	!nm && (Boolean(m) || Object.values(b).some((choice) => choice > 0));

function drawn(entry: CatalogEntry, { festive, skin }: KitItem): boolean {
	if (entry.s === "taunt") {
		// Without its prop it is another taunt.
		return !entry.np;
	}
	// The stage has no weapon skins and no Festive lights.
	return (
		skin === undefined &&
		!festive &&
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
	return catalog && entry && drawn(entry, pick)
		? { cls: catalog.class as TfClass, pick, slot: entry.s, team }
		: undefined;
}
