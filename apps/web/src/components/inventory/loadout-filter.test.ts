/// <reference types="bun" />
// Finding a loadout slot by its name, its item or what is in it (#1771).
import { describe, expect, test } from "bun:test";
import {
	BUILDING_HAT_SLOT_LABEL,
	MINI_HAT_ITEM_TYPE,
	PET_HAT_SLOT_LABEL,
} from "@hype/contracts/mini-hats";

import {
	type ClassSlot,
	isFiltering,
	LOADOUT_LIST,
	matchingClassSlot,
	matchingSlots,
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

test("the mini hat slots are found by slot, group and hat (#1998)", () => {
	const hats = [PET_HAT_SLOT_LABEL, BUILDING_HAT_SLOT_LABEL].flatMap((label) =>
		[1, 2, 3].map((n) =>
			slot(`${label} ${n}`, {
				category: MINI_HAT_ITEM_TYPE,
				group: `${label}s`,
				item: n === 1 ? item(`Mini Hat: ${label} Dueler`) : null,
			})
		)
	);
	const at = (search: string, show: "" | "empty" | "filled" = "") =>
		matchingSlots([...SLOTS, ...hats], { search, show }).map((s) => s.label);
	expect(at("pet hats")).toEqual(["Pet Hat 1", "Pet Hat 2", "Pet Hat 3"]);
	expect(at("building hat 2")).toEqual(["Building Hat 2"]);
	expect(at("dueler")).toEqual(["Pet Hat 1", "Building Hat 1"]);
	expect(at("building hats", "empty")).toEqual([
		"Building Hat 2",
		"Building Hat 3",
	]);
});

describe("the TF2 slots of a class", () => {
	const slotsOf = (cls: { id: string }): ClassSlot[] => [
		{ filled: false, id: "secondary", name: "Pistol", words: "Secondary" },
		cls.id === "spy"
			? { filled: true, id: "melee", name: "Robot Knife", words: "Melee" }
			: { filled: false, id: "melee", words: "Melee" },
		{ filled: false, id: "cosmetic1", words: "Cosmetic 1 Hat" },
	];

	test("are found by class, slot and item, and open there", () => {
		const at = (search: string, only: "" | "scout" = "") => {
			const hit = matchingClassSlot(slotsOf, { search, show: "" }, only);
			return hit ? [hit.cls.id, hit.slot] : null;
		};
		expect(at("knife")).toEqual(["spy", "melee"]);
		expect(at("medic melee")).toEqual(["medic", "melee"]);
		expect(at("heavy hat")).toEqual(["heavy", "cosmetic1"]);
		expect(at("knife", "scout")).toBeNull();
	});

	test("a pick fills its slot, the player's own item does not", () => {
		const first = (show: "filled" | "random") =>
			matchingClassSlot(slotsOf, { search: "", show }, "");
		expect(first("filled")?.cls.id).toBe("spy");
		expect(first("random")).toBeNull();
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
