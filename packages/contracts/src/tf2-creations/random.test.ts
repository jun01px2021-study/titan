/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { type Loadout, loadoutContract, sameLoadout } from "./loadout";
import type { LoadoutItem } from "./loadout-item";
import {
	findRandomProblems,
	MAX_SELECTION,
	normalItem,
	type RandomSlot,
	wearsAnything,
} from "./random";

const BAT: LoadoutItem = { defindex: 0, slot: "melee" };
const HAT: LoadoutItem = { defindex: 111, paint: 0xff_00_00, slot: "cosmetic" };
const OTHER_HAT: LoadoutItem = { defindex: 126, slot: "cosmetic", unusual: 13 };

const scout = (random?: RandomSlot[]): Loadout["Payload"] => ({
	class: "scout",
	held: "primary",
	items: [BAT, HAT],
	...(random && { random }),
	schemaVersion: 1,
});

const messages = (...random: RandomSlot[]) =>
	findRandomProblems(random).map(({ message }) => message);

describe("random slots", () => {
	test("each kind of slot, from everything or from a selection with its looks", () => {
		const random: RandomSlot[] = [
			{ from: "all", items: [], slot: "primary" },
			{ from: "own", items: [HAT, OTHER_HAT], place: 1, slot: "cosmetic" },
			{ from: "all", items: [HAT], place: 2, slot: "cosmetic" },
			{ from: "own", items: [], place: 8, slot: "taunt" },
		];
		expect(messages(...random)).toEqual([]);
		expect(loadoutContract.payload.parse(scout(random))).toEqual(scout(random));
	});

	test("a loadout from before is one without them", () => {
		expect(loadoutContract.payload.parse(scout())).toEqual(scout());
		expect(sameLoadout(scout(), scout([]))).toBe(true);
	});

	test("the Sapper and the build tools are the player's own", () => {
		const read = (slot: string) =>
			loadoutContract.payload.safeParse({
				...scout(),
				random: [{ from: "all", items: [], slot }],
			}).success;
		expect(["pda2", "building", "pda"].map(read)).toEqual([true, false, false]);
	});

	test("a slot is random once, with the number its kind needs", () => {
		const hats: RandomSlot = { from: "all", items: [], slot: "cosmetic" };
		expect(messages({ ...hats, place: 1 }, { ...hats, place: 1 })).toEqual([
			"The cosmetic 1 slot is already random",
		]);
		expect(messages(hats)).toHaveLength(1);
		expect(messages({ ...hats, place: 4 })).toHaveLength(1);
		expect(messages({ from: "all", items: [], slot: "taunt" })).toHaveLength(1);
		expect(
			messages({ from: "all", items: [], place: 1, slot: "melee" })
		).toHaveLength(1);
	});

	test("a selection has items of its slot, each once", () => {
		const own = (...items: LoadoutItem[]) =>
			messages({ from: "own", items, place: 1, slot: "cosmetic" });
		expect(own(HAT, { ...HAT, paint: 1 })).toEqual([
			"This item is already selected",
		]);
		expect(own(BAT)).toEqual(["This item is not for the cosmetic slot"]);
		expect(own({ ...HAT, festive: true })).toEqual([
			"Only weapons can be Australium or Festive",
		]);
	});

	test("a weapon and its Australium are two items", () => {
		const gun: LoadoutItem = { defindex: 13, slot: "primary" };
		const own = (...items: LoadoutItem[]) =>
			messages({ from: "own", items, slot: "primary" });
		expect(own(gun, { ...gun, australium: true })).toEqual([]);
		expect(
			own(
				{ ...gun, australium: true },
				{ australium: true, defindex: 200, slot: "primary" }
			)
		).toEqual(["This item is already selected"]);
	});

	test("a selection and all of them together have a limit", () => {
		const hats = (count: number, place: number): RandomSlot => ({
			from: "own",
			items: Array.from({ length: count }, (_, defindex) => ({
				defindex,
				slot: "cosmetic" as const,
			})),
			place,
			slot: "cosmetic",
		});
		const read = (...random: RandomSlot[]) =>
			loadoutContract.payload.safeParse(scout(random)).success;
		expect(read(hats(MAX_SELECTION, 1), hats(MAX_SELECTION, 2))).toBe(true);
		expect(read(hats(MAX_SELECTION + 1, 1))).toBe(false);
		expect(read(hats(40, 1), hats(40, 2), hats(21, 3))).toBe(false);
	});
});

test("two loadouts are the same with the same random slots, in any order", () => {
	const guns: RandomSlot = { from: "all", items: [], slot: "primary" };
	const hats: RandomSlot = {
		from: "own",
		items: [HAT, OTHER_HAT],
		place: 1,
		slot: "cosmetic",
	};
	expect(
		sameLoadout(
			scout([guns, hats]),
			scout([{ ...hats, items: [OTHER_HAT, HAT] }, guns])
		)
	).toBe(true);
	expect(sameLoadout(scout([guns]), scout())).toBe(false);
	expect(sameLoadout(scout([guns]), scout([{ ...guns, from: "own" }]))).toBe(
		false
	);
});

test("the normal item of a random slot is what the slot had", () => {
	const taunt: LoadoutItem = { defindex: 167, slot: "taunt" };
	const second: LoadoutItem = { defindex: 438, place: 2, slot: "taunt" };
	const items = [HAT, second, BAT, OTHER_HAT, taunt];
	expect(normalItem(items, { slot: "melee" })).toEqual(BAT);
	expect(normalItem(items, { slot: "primary" })).toBeUndefined();
	expect(normalItem(items, { place: 2, slot: "cosmetic" })).toEqual(OTHER_HAT);
	expect(normalItem(items, { place: 3, slot: "cosmetic" })).toBeUndefined();
	expect(normalItem(items, { place: 1, slot: "taunt" })).toEqual(taunt);
	expect(normalItem(items, { place: 2, slot: "taunt" })).toEqual(second);
});

test("a class with only a random slot wears something", () => {
	expect(wearsAnything({ items: [] })).toBe(false);
	expect(wearsAnything({ items: [], random: [] })).toBe(false);
	expect(wearsAnything({ items: [BAT] })).toBe(true);
	expect(wearsAnything({ items: [], random: [{}] })).toBe(true);
});
