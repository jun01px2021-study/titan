import { describe, expect, test } from "bun:test";

import { type LoadoutLink, readLoadout, writeLoadout } from "./loadout-link";

const MIXED: LoadoutLink = {
	cls: "soldier",
	effect: "",
	held: "primary",
	kit: { cosmetic1: { defindex: 378, paint: 12_073_019 } },
	name: "",
	random: {
		cosmetic2: {
			from: "own",
			items: [{ defindex: 501 }, { defindex: 126, style: 1, unusual: 13 }],
		},
		melee: { from: "all", items: [] },
		taunt3: { from: "own", items: [] },
	},
};

describe("the random slots in a loadout link", () => {
	test("come back with their selection and every look in it", () => {
		const link = writeLoadout(MIXED);
		expect(link).toContain(
			"random=melee_all*cosmetic2_own_501_126-s1-u13*taunt3_own"
		);
		expect(readLoadout(link)).toEqual(MIXED);
	});

	test("a class with only random slots is not a starter kit", () => {
		const link = writeLoadout({ ...MIXED, kit: {} });
		expect(readLoadout(link)?.kit).toEqual({});
	});

	test("leave no trace when there are none", () => {
		const { random: _random, ...fixed } = MIXED;
		expect(writeLoadout({ ...fixed, random: {} })).not.toContain("random");
		expect(readLoadout(writeLoadout(fixed))).toEqual(fixed);
	});

	test("a slot, a source or an item nobody knows is left out", () => {
		const read = (random: string) =>
			readLoadout(`c=soldier&primary=18&random=${random}`)?.random;
		expect(read("hat_all*melee_some")).toBeUndefined();
		expect(read("melee_own_x_264_264")).toEqual({
			melee: { from: "own", items: [{ defindex: 264 }] },
		});
	});

	test("a selection longer than the account keeps is cut", () => {
		const many = Array.from({ length: 60 }, (_, n) => n + 1).join("_");
		const link = `c=soldier&random=melee_own_${many}`;
		expect(readLoadout(link)?.random?.melee?.items).toHaveLength(40);
	});
});
