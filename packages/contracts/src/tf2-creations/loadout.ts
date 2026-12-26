// Loadouts (TF2 tool 1): one class, the items it wears and the weapon in its
// hands, exactly what the TF2 builder on /loadout shows. The item rules that
// need no catalog are in ./loadout-item; the server adds the item catalog
// checks on top.

import { z } from "zod";

import { tfClassSchema } from "./common";
import { type CreationTypes, defineCreationContract } from "./creation";
import { loadoutItemsSchema } from "./loadout-item";
import { randomSlotsSchema } from "./random";

/** The weapon slots a merc can hold up in the builder. */
export const HELD_SLOTS = ["primary", "secondary", "melee"] as const;
export const heldSlotSchema = z.enum(HELD_SLOTS);
export type HeldSlot = z.infer<typeof heldSlotSchema>;

export const loadoutContract = defineCreationContract({
	body: {},
	filters: { class: tfClassSchema.optional() },
	kind: "loadout",
	limits: { maxPerOwner: 200, maxRequestBytes: 48 * 1024 },
	path: "loadouts",
	preview: {
		class: tfClassSchema,
		/** The weapon slot in the merc's hands. */
		held: heldSlotSchema,
		items: loadoutItemsSchema,
		/** The slots that get another item at every spawn (./random). */
		random: randomSlotsSchema.optional(),
		schemaVersion: z.literal(1),
	},
});

export type Loadout = CreationTypes<typeof loadoutContract>;

/** A value with its unset fields left out and its keys in order, so that two
 * of the same content read the same. */
function plain(value: unknown): unknown {
	if (Array.isArray(value)) {
		return value.map(plain);
	}
	if (typeof value !== "object" || value === null) {
		return value;
	}
	return Object.entries(value)
		.filter(([, field]) => field !== undefined && field !== false)
		.map(([key, field]) => [key, plain(field)])
		.toSorted(([a], [b]) => String(a).localeCompare(String(b)));
}

/** The items with the order they were picked in left out. */
const inAnyOrder = (items: readonly unknown[]): string[] =>
	items.map((item) => JSON.stringify(plain(item))).toSorted();

/** The same class with the same items, the same random slots and the same
 * weapon in its hands, in whatever order they were picked. */
export function sameLoadout(
	a: Loadout["Payload"],
	b: Loadout["Payload"]
): boolean {
	const text = ({
		class: tfClass,
		held,
		items,
		random = [],
	}: Loadout["Payload"]) =>
		JSON.stringify([
			tfClass,
			held,
			inAnyOrder(items),
			inAnyOrder(
				random.map((one) => ({ ...one, items: inAnyOrder(one.items) }))
			),
		]);
	return text(a) === text(b);
}
