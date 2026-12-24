// A builder loadout as the saves routes store it, and back. The builder
// keeps a loadout as its link (class, its slots, the weapon in hand); the
// account keeps the contract's payload (class, items by slot, the weapon in
// hand). No React here.

import type { Loadout } from "@hype/contracts/tf2-creations/index";
import {
	findLoadoutItemProblems,
	type LoadoutItem,
} from "@hype/contracts/tf2-creations/loadout-item";
import type { ClassCatalog, MercSpec } from "@hype/tf-stage";

import {
	COSMETIC_SLOTS,
	crownedKit,
	type Kit,
	type KitItem,
	mercSpec,
	SLOT_IDS,
	savedSlot,
	starterKit,
} from "../loadout-kit";
import {
	type LoadoutLink,
	MAX_LOADOUT_NAME,
	writeLoadout,
} from "../loadout-link";

export type LoadoutPayload = Loadout["Payload"];

/** What an item keeps of its look, without the fields it has none of. */
function kept({
	australium,
	festive,
	killstreak,
	killstreaker,
	paint,
	parts,
	quality,
	sheen,
	skin,
	spells,
	style,
	unusual,
	wear,
}: KitItem | LoadoutItem): Omit<KitItem, "defindex"> {
	return {
		...(australium ? { australium } : {}),
		...(festive ? { festive } : {}),
		...(killstreak === undefined ? {} : { killstreak }),
		...(killstreaker === undefined ? {} : { killstreaker }),
		...(paint === undefined ? {} : { paint }),
		...(parts === undefined ? {} : { parts }),
		...(quality === undefined ? {} : { quality }),
		...(sheen === undefined ? {} : { sheen }),
		...(skin === undefined ? {} : { skin }),
		...(spells === undefined ? {} : { spells }),
		...(style === undefined ? {} : { style }),
		...(unusual === undefined ? {} : { unusual }),
		...(wear === undefined ? {} : { wear }),
	};
}

/** Whether two picks of an item have the same look: paint, effect, spells and
 * all the rest. */
export const sameLook = (a: KitItem, b: KitItem): boolean =>
	JSON.stringify(kept(a)) === JSON.stringify(kept(b));

/** What the account keeps of a class with this kit. */
export const kitPayload = (
	cls: LoadoutLink["cls"],
	held: LoadoutLink["held"],
	kit: Kit
): LoadoutPayload => ({
	class: cls,
	held,
	items: SLOT_IDS.flatMap((slot): LoadoutItem[] => {
		const pick = kit[slot];
		return pick
			? [{ defindex: pick.defindex, slot: savedSlot(slot), ...kept(pick) }]
			: [];
	}),
	schemaVersion: 1,
});

/**
 * What the account keeps of a builder loadout. A class that still wears what
 * it walked in with is saved in exactly that. The one effect of an older link
 * rides on its first cosmetic, as it does in TF2.
 */
export function loadoutPayload(
	loadout: LoadoutLink,
	catalog: ClassCatalog
): LoadoutPayload {
	const kit = crownedKit(
		loadout.kit ?? starterKit(catalog, loadout.cls),
		loadout.effect
	);
	return kitPayload(loadout.cls, loadout.held, kit);
}

/** The first thing the item rules refuse in a payload, in words; null when
 * it can be sent. */
export function payloadProblem(payload: LoadoutPayload): string | null {
	return findLoadoutItemProblems(payload.items)[0]?.message ?? null;
}

/**
 * A saved loadout back in the builder's shape. Cosmetics fill the three
 * cosmetic slots in order, and a slot the builder does not have is left out.
 */
export function payloadLoadout(
	payload: LoadoutPayload,
	name: string
): LoadoutLink {
	const kit: Kit = {};
	const free = [...COSMETIC_SLOTS];
	for (const item of payload.items) {
		const slot =
			item.slot === "cosmetic"
				? free.shift()
				: SLOT_IDS.find((id) => id === item.slot);
		if (slot) {
			kit[slot] = { defindex: item.defindex, ...kept(item) };
		}
	}
	return {
		cls: payload.class,
		effect: "",
		held: payload.held,
		kit,
		name: name.slice(0, MAX_LOADOUT_NAME),
	};
}

/** Two payloads that dress the same merc the same way. */
export function samePayload(a: LoadoutPayload, b: LoadoutPayload): boolean {
	return (
		writeLoadout(payloadLoadout(a, "")) === writeLoadout(payloadLoadout(b, ""))
	);
}

/** The merc the stage draws for a saved loadout, as the builder draws it. */
export function payloadMerc(
	payload: LoadoutPayload,
	catalog: ClassCatalog
): MercSpec {
	const link = payloadLoadout(payload, "");
	return mercSpec(catalog, link.cls, link.kit, link.held, link.effect);
}

/** Where a saved loadout opens in the builder. */
export function openHref(slug: string): string {
	return `/loadout/builder?l=${slug}`;
}
