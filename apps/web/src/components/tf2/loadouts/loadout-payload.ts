// A builder loadout as the saves routes store it, and back. The builder
// keeps a loadout as its link (class, its slots, the weapon in hand); the
// account keeps the contract's payload (class, items by slot, the weapon in
// hand). No React here.

import type { Loadout } from "@hype/contracts/tf2-creations/index";
import {
	findLoadoutItemProblems,
	type LoadoutItem,
} from "@hype/contracts/tf2-creations/loadout-item";
import {
	findRandomProblems,
	type RandomSlot,
} from "@hype/contracts/tf2-creations/random";
import type { ClassCatalog, MercSpec } from "@hype/tf-stage";

import {
	COSMETIC_SLOTS,
	crownedKit,
	type Kit,
	type KitItem,
	mercSpec,
	SLOT_IDS,
	type SlotId,
	savedSlot,
	starterKit,
} from "../loadout-kit";
import {
	type LoadoutLink,
	MAX_LOADOUT_NAME,
	writeLoadout,
} from "../loadout-link";
import {
	type RandomSlots,
	randomPlace,
	randomSlotAt,
	settled,
} from "../random-slots";
import { isTauntSlot, tauntPlace, tauntSlotAt } from "../taunt-slots";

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

/** A taunt's slot number, 2 to 8; one without it is in the first slot, as
 * the taunts saved when there was only one. */
const placeOf = (slot: SlotId): Pick<LoadoutItem, "place"> =>
	isTauntSlot(slot) && slot !== "taunt" ? { place: tauntPlace(slot) } : {};

/** The random slots as the account keeps them. */
const savedRandom = (random: RandomSlots): RandomSlot[] =>
	SLOT_IDS.flatMap((slot): RandomSlot[] => {
		const picks = random[slot];
		return picks
			? [
					{
						from: picks.from,
						items: picks.items.map((item) => ({
							defindex: item.defindex,
							slot: savedSlot(slot),
							...kept(item),
						})),
						slot: savedSlot(slot),
						...randomPlace(slot),
					},
				]
			: [];
	});

/** What the account keeps of a class with this kit and these random slots. */
export function kitPayload(
	cls: LoadoutLink["cls"],
	held: LoadoutLink["held"],
	kit: Kit,
	random: RandomSlots = {}
): LoadoutPayload {
	const dressed = settled({ kit, random });
	const slots = savedRandom(dressed.random);
	return {
		class: cls,
		held,
		items: SLOT_IDS.flatMap((slot): LoadoutItem[] => {
			const pick = dressed.kit[slot];
			return pick
				? [
						{
							defindex: pick.defindex,
							slot: savedSlot(slot),
							...placeOf(slot),
							...kept(pick),
						},
					]
				: [];
		}),
		...(slots.length > 0 ? { random: slots } : {}),
		schemaVersion: 1,
	};
}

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
	return kitPayload(loadout.cls, loadout.held, kit, loadout.random);
}

/** The first thing the item rules refuse in a payload, in words; null when
 * it can be sent. */
export function payloadProblem(payload: LoadoutPayload): string | null {
	const [problem] = [
		...findLoadoutItemProblems(payload.items),
		...findRandomProblems(payload.random ?? []),
	];
	return problem?.message ?? null;
}

/** The builder's slot of a saved item: `free` are the cosmetic slots nothing
 * is in yet, and a cosmetic takes the first of them. */
function slotOf(
	{ place, slot }: Pick<LoadoutItem, "place" | "slot">,
	free: SlotId[] = [...COSMETIC_SLOTS]
): SlotId | undefined {
	if (slot === "taunt") {
		return tauntSlotAt(place);
	}
	return slot === "cosmetic"
		? free.shift()
		: SLOT_IDS.find((id) => id === slot);
}

/** The random slots of a saved loadout, by the builder's slots. */
function payloadRandom({ random = [] }: LoadoutPayload): RandomSlots {
	const slots: RandomSlots = {};
	for (const entry of random) {
		const slot = randomSlotAt(entry);
		if (slot) {
			slots[slot] = {
				from: entry.from,
				items: entry.items.map((item) => ({
					defindex: item.defindex,
					...kept(item),
				})),
			};
		}
	}
	return slots;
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
	const free: SlotId[] = [...COSMETIC_SLOTS];
	for (const item of payload.items) {
		const slot = slotOf(item, free);
		if (slot) {
			kit[slot] = { defindex: item.defindex, ...kept(item) };
		}
	}
	const random = payloadRandom(payload);
	return {
		cls: payload.class,
		effect: "",
		held: payload.held,
		kit,
		name: name.slice(0, MAX_LOADOUT_NAME),
		...(Object.keys(random).length > 0 ? { random } : {}),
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

/** The page of a saved loadout, for anybody with the link. */
export function openHref(slug: string): string {
	return `/loadout/shared/${slug}`;
}

/** The page of a loadout whose items are in its link: ones nobody saved, or
 * a saved one with changes on top. */
export function loadoutHref(loadout: LoadoutLink, slug?: string): string {
	return `${slug ? openHref(slug) : "/loadout/shared"}?${writeLoadout(loadout)}`;
}

/** The page of a whole shared preset. */
export function presetHref(slug: string): string {
	return `/loadout/preset/${slug}`;
}
