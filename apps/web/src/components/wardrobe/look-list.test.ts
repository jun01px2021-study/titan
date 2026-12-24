/// <reference types="bun" />
// The full lists of the Loadout's Website part (#1888): the groups, the search,
// what comes first, and the picture data of every effect.
import { describe, expect, test } from "bun:test";
import { UNUSUAL_EFFECTS } from "@hype/contracts/unusual-effect-list";
import type { WardrobeCatalogItem } from "@hype/contracts/wardrobe";

import { inLookSlot, wornLook } from "@/components/flair/look-slots";

import served from "../../../../../tools/tf-assets/served-manifest.json";

import {
	ANY_GROUP,
	classesNote,
	lookFacets,
	lookSections,
	shownLooks,
	wardrobeDto,
} from "./look-list";

const look = (
	item: Pick<WardrobeCatalogItem, "id" | "kind" | "name"> &
		Partial<WardrobeCatalogItem>
): WardrobeCatalogItem => ({ image: "", ...item });

const EFFECTS = [
	look({
		group: "hat",
		id: "unusual-burning-flames",
		kind: "unusual",
		name: "Burning Flames",
	}),
	look({ id: "unusual-34", kind: "unusual", name: "Bubbling" }),
	look({ id: "unusual-701", kind: "unusual", name: "Hot" }),
	look({ id: "unusual-3001", kind: "unusual", name: "Showstopper" }),
];
const TAUNTS = [
	look({ id: "taunt-1", kind: "taunt", name: "High Five!" }),
	look({ classes: ["spy"], id: "taunt-2", kind: "taunt", name: "Vision" }),
];

const all = {
	group: ANY_GROUP,
	owned: new Set<string>(),
	query: "",
	sort: "catalog",
	worn: undefined,
} as const;
const ids = (items: readonly WardrobeCatalogItem[]) =>
	items.map(({ id }) => id);

describe("the full lists of looks", () => {
	test("what is worn comes first, then what is owned", () => {
		expect(
			ids(
				shownLooks(EFFECTS, {
					...all,
					owned: new Set(["unusual-701", "unusual-3001"]),
					worn: "unusual-3001",
				})
			)
		).toEqual([
			"unusual-3001",
			"unusual-701",
			"unusual-burning-flames",
			"unusual-34",
		]);
	});
	test("a search and the order by name", () => {
		expect(ids(shownLooks(EFFECTS, { ...all, query: "bub" }))).toEqual([
			"unusual-34",
		]);
		expect(ids(shownLooks(EFFECTS, { ...all, sort: "name" }))[0]).toBe(
			"unusual-34"
		);
	});
	test("effects fall in the groups TF2 has", () => {
		expect(lookFacets(EFFECTS, "unusual")).toEqual([
			{ count: 2, value: "hat" },
			{ count: 1, value: "taunt" },
			{ count: 1, value: "weapon" },
		]);
		expect(ids(shownLooks(EFFECTS, { ...all, group: "weapon" }))).toEqual([
			"unusual-701",
		]);
	});
	test("a class has the taunts it can do", () => {
		expect(ids(shownLooks(TAUNTS, { ...all, group: "spy" }))).toEqual([
			"taunt-1",
			"taunt-2",
		]);
		expect(ids(shownLooks(TAUNTS, { ...all, group: "pyro" }))).toEqual([
			"taunt-1",
		]);
		expect(classesNote(["spy"])).toBe("Spy only");
		expect(classesNote(["spy", "pyro"])).toBe("2 classes");
		expect(classesNote(undefined)).toBeUndefined();
	});
	test("poses: yours, still, moving, then those with a weapon (#1968)", () => {
		const poses = [
			look({ id: "stance-stand_primary", kind: "stance", name: "Primary" }),
			look({ id: "taunt-1", kind: "taunt", name: "High Five!" }),
			look({ id: "stance-winner", kind: "stance", name: "Winner" }),
			look({ id: "avatar-laugh", kind: "avatar", name: "Laugh" }),
			look({ id: "taunt-3", kind: "taunt", name: "Conga" }),
		];
		expect(poses.every(({ kind }) => inLookSlot(kind, "pose"))).toBe(true);
		expect(EFFECTS.some(({ kind }) => inLookSlot(kind, "pose"))).toBe(false);
		const owned = new Set(["taunt-3"]);
		const list = shownLooks(poses, { ...all, owned });
		expect(ids(list)).toEqual([
			"taunt-3",
			"stance-winner",
			"taunt-1",
			"avatar-laugh",
			"stance-stand_primary",
		]);
		expect(
			lookSections(list, owned).map(({ id, items }) => [id, items.length])
		).toEqual([
			["yours", 1],
			["still", 1],
			["moving", 2],
			["weapon", 1],
		]);
		expect(ids(shownLooks(poses, { ...all, act: "still" }))).toEqual([
			"stance-winner",
			"stance-stand_primary",
		]);
		expect(ids(shownLooks(poses, { ...all, mineOnly: true, owned }))).toEqual([
			"taunt-3",
		]);
	});
	test("a slot has the one pose that is on, whatever its kind", () => {
		const worn = { avatar: "avatar-laugh", unusual: "unusual-34" };
		expect(wornLook(worn, "pose")).toBe("avatar-laugh");
		expect(wornLook(worn, "unusual")).toBe("unusual-34");
		expect(wornLook({}, "pose")).toBeUndefined();
	});
	test("an entry has the price of its kind and says who can do it", () => {
		const [, taunt] = TAUNTS.map(wardrobeDto);
		expect(taunt?.priceCents).toBe(6000);
		expect(taunt?.blurb).toContain("Spy only.");
		expect(EFFECTS.map((item) => wardrobeDto(item).priceCents)).toEqual([
			36_000, 36_000, 36_000, 36_000,
		]);
	});
	test("the site serves the particles of every effect", () => {
		const files = new Set(served.files);
		expect(
			UNUSUAL_EFFECTS.filter(
				({ id }) => !files.has(`/assets/tf2/fx-all/fx/${id}.json`)
			)
		).toEqual([]);
	});
});
