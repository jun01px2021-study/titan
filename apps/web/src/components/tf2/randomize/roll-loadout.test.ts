import { describe, expect, test } from "bun:test";
import type { OwnedItem } from "@hype/contracts/tf2-trading";
import {
	type CatalogEntry,
	type ClassCatalog,
	catalogItem,
	TF_CLASSES,
	UNUSUAL_BY_TF_ID,
} from "@hype/tf-stage";

import { makeDice } from "@/lib/randomize/dice";

import { COSMETIC_SLOTS, type Kit } from "../loadout-kit";
import {
	CANS,
	COLOURS,
	fitKit,
	hatSlot,
	type LoadoutPart,
	type LoadoutRoll,
	rollClass,
	rollKit,
} from "./roll-loadout";

const ROLLS = 300;

const cosmetic = (
	n: string,
	r: string[] | undefined,
	more: Partial<CatalogEntry> = {}
): CatalogEntry => ({ i: n, m: n, n, s: "cosmetic", ...(r && { r }), ...more });

const weapon = (n: string, s: string): CatalogEntry => ({ i: n, m: n, n, s });

const CATALOG: ClassCatalog = {
	class: "soldier",
	items: {
		"6": weapon("Shovel", "melee"),
		"10": weapon("Shotgun", "secondary"),
		"18": weapon("Rocket Launcher", "primary"),
		"127": weapon("Direct Hit", "primary"),
		"128": weapon("Equalizer", "melee"),
		"129": weapon("Buff Banner", "secondary"),
		"200": cosmetic("Captain", ["hat"], { p: 1 }),
		"201": cosmetic("Helmet", ["hat", "glasses"]),
		"202": cosmetic("Mask", ["whole_head", "hat", "face", "glasses"], { p: 1 }),
		"203": cosmetic("Shades", ["glasses"], { p: 1 }),
		"204": cosmetic("Pipe", ["face"]),
		"205": cosmetic("Coat", ["shirt"], { p: 1 }),
		"206": cosmetic("Boots", ["feet"], { p: 1 }),
		"207": cosmetic("Medal", ["medal"]),
		"208": cosmetic("Somewhere", undefined),
		"209": { n: "Newest", nm: 1, r: ["hat"], s: "cosmetic" },
		"210": cosmetic("Pumpkin", ["hat"], { h: "halloween_or_fullmoon", p: 1 }),
		"211": cosmetic("Cape", ["back"], { h: "halloween_or_fullmoon" }),
	},
	stock: { melee: 6, primary: 18, secondary: 10 },
	v: 1,
};

const KIT: Kit = {
	cosmetic1: { defindex: 200, paint: 0x14_14_14, unusual: 13 },
	cosmetic2: { defindex: 206, paint: 0x14_14_14 },
	melee: { defindex: 6 },
	primary: { defindex: 18, skin: 3, wear: 2 },
	secondary: { defindex: 10 },
	taunt: { defindex: 1118 },
};

const ALL: LoadoutPart[] = [
	"class",
	"weapons",
	"cosmetics",
	"paint",
	"unusual",
];

function rolls(
	parts: LoadoutPart[],
	more: Partial<Omit<LoadoutRoll, "dice" | "parts">> = {}
): Kit[] {
	return Array.from({ length: ROLLS }, (_, seed) =>
		rollKit({
			catalog: CATALOG,
			colour: "any",
			dice: makeDice(seed),
			kit: KIT,
			owned: null,
			parts: new Set(parts),
			theme: "any",
			...more,
		})
	);
}

const worn = (kit: Kit) => COSMETIC_SLOTS.flatMap((slot) => kit[slot] ?? []);
const entryOf = (defindex: number) =>
	catalogItem(CATALOG, defindex) as CatalogEntry;

const copy = (spec: OwnedItem["spec"]): OwnedItem => ({
	assetId: String(spec.defindex),
	classes: ["soldier"],
	iconUrl: "",
	name: "",
	spec,
	tradable: true,
});

describe("a loadout rolled from every item", () => {
	const kits = rolls(ALL);

	test("fills each weapon slot with a weapon of that slot", () => {
		for (const kit of kits) {
			for (const slot of ["primary", "secondary", "melee"] as const) {
				expect(entryOf(kit[slot]?.defindex ?? -1).s).toBe(slot);
			}
		}
	});

	test("never puts two cosmetics on the same part of the body", () => {
		for (const kit of kits) {
			const regions = worn(kit).flatMap(
				({ defindex }) => entryOf(defindex).r ?? []
			);
			expect(new Set(regions).size).toBe(regions.length);
			expect(worn(kit).length).toBeGreaterThan(1);
		}
	});

	test("leaves out medals, holiday items and items with no 3D model", () => {
		for (const { defindex } of kits.flatMap(worn)) {
			const { h, nm, r } = entryOf(defindex);
			expect([h, nm, r?.includes("medal")]).toEqual([
				undefined,
				undefined,
				false,
			]);
		}
	});

	test("paints only what takes paint, in one colour", () => {
		for (const kit of kits) {
			const painted = worn(kit).filter(({ paint }) => paint !== undefined);
			expect(new Set(painted.map(({ paint }) => paint)).size).toBeLessThan(2);
			expect(painted.every(({ defindex }) => entryOf(defindex).p)).toBe(true);
		}
	});

	test("puts at most one effect on, and it is on the hat", () => {
		for (const kit of kits) {
			const crowned = COSMETIC_SLOTS.filter((slot) => kit[slot]?.unusual);
			expect(crowned.length).toBeLessThan(2);
			for (const slot of crowned) {
				expect(slot).toBe(hatSlot(CATALOG, kit) as typeof slot);
				expect(UNUSUAL_BY_TF_ID[kit[slot]?.unusual ?? 0]).toBeDefined();
			}
		}
	});

	test("comes out different", () => {
		expect(
			new Set(kits.map((kit) => JSON.stringify(kit))).size
		).toBeGreaterThan(ROLLS / 4);
	});
});

describe("the parts that are kept", () => {
	test("new weapons leave the rest as it was", () => {
		for (const { melee, primary, secondary, ...rest } of rolls(["weapons"])) {
			const { melee: _m, primary: _p, secondary: _s, ...before } = KIT;
			expect(rest).toEqual(before);
			expect([primary, secondary, melee]).toEqual([
				{ defindex: 127 },
				{ defindex: 129 },
				{ defindex: 128 },
			]);
		}
	});

	test("new cosmetics take the paint and the effect over", () => {
		for (const kit of rolls(["cosmetics"])) {
			for (const item of worn(kit)) {
				expect(item.paint).toBe(
					entryOf(item.defindex).p ? 0x14_14_14 : undefined
				);
			}
			const slot = hatSlot(CATALOG, kit);
			expect(slot && kit[slot]?.unusual).toBe(13);
			expect(kit.primary).toEqual(KIT.primary);
		}
	});

	test("only paint, or only the effect, always changes it", () => {
		for (const kit of rolls(["paint"])) {
			expect(kit.cosmetic1?.paint).not.toBe(0x14_14_14);
			expect(kit.cosmetic1?.paint).toBeDefined();
			expect(kit.cosmetic1?.paint).toBe(kit.cosmetic2?.paint as number);
			expect(kit.cosmetic1?.unusual).toBe(13);
		}
		for (const kit of rolls(["unusual"])) {
			expect(kit.cosmetic1?.unusual).toBeDefined();
			expect(kit.cosmetic1?.unusual).not.toBe(13);
			expect(kit.cosmetic1?.paint).toBe(0x14_14_14);
		}
	});

	test("another class keeps what it can wear in the same slot", () => {
		const other: ClassCatalog = {
			...CATALOG,
			items: {
				"10": weapon("Shotgun", "primary"),
				"200": entryOf(200),
			},
		};
		expect(fitKit(other, KIT)).toEqual({ cosmetic1: KIT.cosmetic1 });
	});
});

describe("the options", () => {
	test("a colour is used every time, from its own cans", () => {
		for (const { id } of COLOURS) {
			expect(CANS[id].length).toBeGreaterThan(1);
			if (id === "any") {
				continue;
			}
			for (const kit of rolls(ALL, { colour: id })) {
				for (const { defindex, paint } of worn(kit)) {
					if (entryOf(defindex).p) {
						expect(CANS[id]).toContain(paint as number);
					}
				}
			}
		}
	});

	test("Halloween deals only what is worn on Halloween", () => {
		for (const kit of rolls(ALL, { theme: "halloween" })) {
			expect(worn(kit).map(({ defindex }) => defindex)).toEqual([210, 211]);
		}
	});

	test("only owned items come up, as they are, and stock weapons", () => {
		const owned = [
			copy({ defindex: 127, killstreak: 3, skin: 7, wear: 1 }),
			copy({ defindex: 203, paint: 0x58_85_a2 }),
			copy({ defindex: 200, effect: 3001 }),
			copy({ defindex: 5021 }),
		];
		for (const kit of rolls(ALL, { owned })) {
			expect(kit.primary).toEqual({
				defindex: 127,
				killstreak: 3,
				skin: 7,
				wear: 1,
			});
			expect(kit.secondary).toEqual({ defindex: 10 });
			expect(kit.cosmetic1).toEqual({ defindex: 200, unusual: 3001 });
			// A BLU team colour is kept as its can.
			expect(kit.cosmetic2).toEqual({ defindex: 203, paint: 0xb8_38_3b });
			expect(kit.cosmetic3).toBeUndefined();
		}
	});

	test("nothing owned leaves stock and no cosmetics", () => {
		for (const kit of rolls(ALL, { owned: [] })) {
			expect(worn(kit)).toEqual([]);
			expect(kit.primary).toEqual({ defindex: 18 });
		}
	});
});

test("another class is never the same one, and one the items are for", () => {
	for (let seed = 0; seed < ROLLS; seed += 1) {
		const dice = makeDice(seed);
		expect(rollClass(dice, "soldier", TF_CLASSES, null)).not.toBe("soldier");
		expect(
			rollClass(dice, "scout", TF_CLASSES, [copy({ defindex: 127 })])
		).toBe("soldier");
	}
});
