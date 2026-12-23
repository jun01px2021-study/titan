/// <reference types="bun" />
// Finding a loadout slot by its name, its item or what is in it (#1771).
import { describe, expect, test } from "bun:test";

import {
	type HeldWeapon,
	isFiltering,
	LOADOUT_LIST,
	matchingSlots,
	matchingWeapon,
} from "./loadout-filter";
import type { LoadoutSlotView } from "./types";

const slot = (
	label: string,
	fields: Partial<LoadoutSlotView> = {}
): LoadoutSlotView => ({
	category: "Emote",
	favourite: false,
	group: "Emotes",
	item: null,
	label,
	poolSize: null,
	random: false,
	rolled: null,
	slot: 1,
	...fields,
});
const item = (name: string) =>
	({ image: "", itemId: name, name, quality: "Rare" }) as never;

const SLOTS = [
	slot("Emote 1", { item: item("#ff0000Backflip") }),
	slot("Emote 2"),
	slot("Emote 12", { poolSize: 4, random: true, rolled: item("Moonwalk") }),
	slot("Trail", { category: "Trail", group: "Cosmetics" }),
];
const find = (search: string, show: "" | "empty" | "filled" | "random" = "") =>
	matchingSlots(SLOTS, { search, show }).map((one) => one.label);

describe("loadout slots", () => {
	test("are found by slot, group and item name", () => {
		expect(find("emote 2")).toEqual(["Emote 2"]);
		expect(find("cosmetics")).toEqual(["Trail"]);
		expect(find("backflip")).toEqual(["Emote 1"]);
		expect(find("moonwalk")).toEqual(["Emote 12"]);
	});

	test("filter to empty, filled and random ones", () => {
		expect(find("", "empty")).toEqual(["Emote 2", "Trail"]);
		expect(find("", "filled")).toEqual(["Emote 1"]);
		expect(find("", "random")).toEqual(["Emote 12"]);
		expect(find("emote", "empty")).toEqual(["Emote 2"]);
	});

	test("all of them show without a filter", () => {
		expect(find(" ")).toHaveLength(SLOTS.length);
		expect(isFiltering({ search: " ", show: "" })).toBe(false);
	});
});

describe("weapon slots", () => {
	const held = (cls: { id: string }, at: number): HeldWeapon | null =>
		cls.id === "spy" && at === 2 ? { kept: true, name: "Robot Knife" } : null;

	test("are found by class, slot and weapon, and open there", () => {
		const at = (search: string, only: "" | "scout" = "") => {
			const hit = matchingWeapon(held, { search, show: "" }, only);
			return hit ? [hit.cls.id, hit.slot] : null;
		};
		expect(at("knife")).toEqual(["spy", 2]);
		expect(at("medic melee")).toEqual(["medic", 2]);
		expect(at("knife", "scout")).toBeNull();
	});

	test("a kept weapon fills its slot, a TF2 weapon does not", () => {
		const filled = matchingWeapon(held, { search: "", show: "filled" }, "");
		expect(filled?.cls.id).toBe("spy");
		expect(matchingWeapon(held, { search: "", show: "random" }, "")).toBeNull();
	});
});

test("a link's filters win over the kept ones", () => {
	const link = new URLSearchParams("show=random&class=medic");
	expect(LOADOUT_LIST.fromLink(link)).toEqual({
		class: "medic",
		show: "random",
	});
	expect(LOADOUT_LIST.fromLink(new URLSearchParams("show=nope"))).toBeNull();
});
