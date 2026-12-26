// The random slots of a TF2 loadout (#2285). A slot set to Random gets another
// item at every spawn: from everything the class can wear there, or from the
// player's own selection. The loadout's `items` keep what the slot had before:
// the normal item, which the slot falls back to when nothing can be picked. So
// a reader that knows nothing of random slots still sees a whole loadout. The
// game server picks (titan-tf2loadout), and tells the site what it picked.

import { z } from "zod";

import { goldWeapon } from "../tf2-items/gold";
import {
	type LoadoutItem,
	loadoutItemProblems,
	loadoutItemSchema,
	loadoutSlotSchema,
	MAX_COSMETICS,
	MAX_TAUNTS,
} from "./loadout-item";

/** The slots that can be random: those whose item the game server puts in the
 * player's hands. The Sapper, the build tools and the Disguise Kit are always
 * the player's own. */
export const RANDOM_SLOTS = [
	"primary",
	"secondary",
	"melee",
	"pda2",
	"cosmetic",
	"taunt",
] as const;
const randomSlotNameSchema = loadoutSlotSchema.extract(RANDOM_SLOTS);
export type RandomSlotName = z.infer<typeof randomSlotNameSchema>;

/** The most items in the player's own selection of one slot, and of all the
 * slots of a class together. */
export const MAX_SELECTION = 40;
export const MAX_SELECTED = 100;

export const randomSlotSchema = z
	.object({
		/** Everything the class can wear there, or the player's own selection. */
		from: z.enum(["all", "own"]),
		/** The player's selection, each with its own look. It stays while the slot
		 * picks from everything, and an item of it then keeps its look. */
		items: z.array(loadoutItemSchema).max(MAX_SELECTION),
		/** Which of the three cosmetics (the first is 1) or of the eight taunt
		 * slots. A weapon slot has none. */
		place: z.number().int().min(1).max(MAX_TAUNTS).optional(),
		slot: randomSlotNameSchema,
	})
	.strict();
export type RandomSlot = z.infer<typeof randomSlotSchema>;

/** The slot of one random entry: "primary", "cosmetic 2". */
export const randomSlotKey = ({
	place,
	slot,
}: Pick<RandomSlot, "place" | "slot">): string =>
	place === undefined ? slot : `${slot} ${place}`;

/** Whether two items are one of the picker's list. A weapon and its Australium
 * are two. */
export const samePick = (
	a: Pick<LoadoutItem, "australium" | "defindex">,
	b: Pick<LoadoutItem, "australium" | "defindex">
): boolean =>
	Boolean(a.australium) === Boolean(b.australium) &&
	(a.defindex === b.defindex ||
		(Boolean(a.australium) &&
			goldWeapon(a.defindex)?.defindex === goldWeapon(b.defindex)?.defindex));

/** What a slot's place has to be; undefined when it is. */
function placeProblem({ place, slot }: RandomSlot): string | undefined {
	if (slot === "cosmetic") {
		return place !== undefined && place <= MAX_COSMETICS
			? undefined
			: `A random cosmetic is number 1 to ${MAX_COSMETICS}`;
	}
	if (slot === "taunt") {
		return place === undefined
			? `A random taunt is in slot 1 to ${MAX_TAUNTS}`
			: undefined;
	}
	return place === undefined
		? undefined
		: "Only cosmetics and taunts have a slot number";
}

interface RandomProblem {
	message: string;
	path: (number | string)[];
}

function selectionProblems({ items, slot }: RandomSlot): RandomProblem[] {
	return items.flatMap((item, at) => {
		const messages = loadoutItemProblems(item);
		if (item.slot !== slot) {
			messages.push(`This item is not for the ${slot} slot`);
		}
		if (item.place !== undefined) {
			messages.push("A selected item has no slot number");
		}
		if (items.slice(0, at).some((other) => samePick(other, item))) {
			messages.push("This item is already selected");
		}
		return messages.map((message) => ({ message, path: ["items", at] }));
	});
}

/** Everything wrong with the random slots that needs no item data. */
export function findRandomProblems(
	random: readonly RandomSlot[]
): RandomProblem[] {
	const problems: RandomProblem[] = random.flatMap((one, index) => {
		const place = placeProblem(one);
		const key = randomSlotKey(one);
		const twice = random
			.slice(0, index)
			.some((other) => randomSlotKey(other) === key);
		return [
			...(place ? [{ message: place, path: [index, "place"] }] : []),
			...(twice
				? [{ message: `The ${key} slot is already random`, path: [index] }]
				: []),
			...selectionProblems(one).map(({ message, path }) => ({
				message,
				path: [index, ...path],
			})),
		];
	});
	const selected = random.reduce((sum, { items }) => sum + items.length, 0);
	if (selected > MAX_SELECTED) {
		problems.push({
			message: `At most ${MAX_SELECTED} items in the selections of a class`,
			path: [],
		});
	}
	return problems;
}

/** One entry per slot of a loadout at the most. */
const MAX_RANDOM = RANDOM_SLOTS.length - 2 + MAX_COSMETICS + MAX_TAUNTS;

export const randomSlotsSchema = z
	.array(randomSlotSchema)
	.max(MAX_RANDOM)
	.superRefine((random, ctx) => {
		for (const { message, path } of findRandomProblems(random)) {
			ctx.addIssue({ code: "custom", message, path });
		}
	});

/** Whether a class has anything in its loadout: an item or a random slot. */
export const wearsAnything = ({
	items,
	random = [],
}: {
	items: readonly unknown[];
	random?: readonly unknown[];
}): boolean => items.length > 0 || random.length > 0;

/** The normal item of a random slot: what the slot falls back to. */
export function normalItem(
	items: readonly LoadoutItem[],
	{ place, slot }: Pick<RandomSlot, "place" | "slot">
): LoadoutItem | undefined {
	const there = items.filter((item) => item.slot === slot);
	return slot === "taunt"
		? there.find((item) => (item.place ?? 1) === place)
		: there[(place ?? 1) - 1];
}
