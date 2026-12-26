import { describe, expect, test } from "bun:test";

import { UNUSUAL_HAT_ROWS } from "../unusual-hat-rows";
import {
	isPetGenes,
	PET_COLOURS,
	PET_EFFECTS,
	PET_GENE_KEYS,
	PET_MOODS,
	PET_PERKS,
	PET_RARITIES,
	PET_RARITY_ODDS,
	PET_ROLL_ODDS,
	PET_ROLLED_PERKS,
	type PetGene,
	type PetGenes,
	petColour,
	petEffect,
	petMood,
	petPerkKeys,
	petRarity,
	petSize,
	petSkin,
	type RandomSource,
	rollPetGenes,
} from "./genes";
import { PET_SIZE_LIMITS, type PetSpecies, petSkins } from "./species";

const SPECIES: PetSpecies = {
	colourable: true,
	favourite: "bread",
	id: 1,
	name: "Test",
	size: PET_SIZE_LIMITS,
	skin: 1,
	skins: 3,
};
const COLOUR_RE = /^[0-9A-F]{6}$/;

/** The same numbers on every run (a small linear generator). */
function seeded(seed: number): RandomSource {
	let state = seed;
	return () => {
		state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
		return state / 4_294_967_296;
	};
}

const showing = (values: Record<string, number>): PetGenes =>
	Object.fromEntries(
		Object.entries(values).map(([key, shown]): [string, PetGene] => [
			key,
			{ hidden: [0, 0], shown },
		])
	);

const many = (count: number): Required<PetGenes>[] => {
	const random = seeded(1608);
	return Array.from({ length: count }, () => rollPetGenes(random, SPECIES));
};

describe("lists a gene points into", () => {
	test("the start of each list never moves", () => {
		// A stored gene is a place in these lists: only ever add at the end.
		expect(PET_RARITIES).toEqual([
			"Common",
			"Uncommon",
			"Rare",
			"Epic",
			"Legendary",
			"Mythic",
		]);
		expect(PET_MOODS.slice(0, 6)).toEqual([
			"calm",
			"playful",
			"shy",
			"brave",
			"lazy",
			"curious",
		]);
		expect(PET_PERKS.slice(0, 7)).toEqual([
			"xp",
			"credits",
			"contracts",
			"luck",
			"present",
			"wear",
			"cash",
		]);
		expect(PET_COLOURS.slice(0, 4)).toEqual(["", "FF6B6B", "FFA94D", "FFE066"]);
		expect(PET_EFFECTS.slice(0, 2)).toEqual([
			"",
			"unusual_calmsnowfall_parent",
		]);
	});

	test("colours are RRGGBB and effects are ones the game has", () => {
		for (const colour of PET_COLOURS.slice(1)) {
			expect(colour).toMatch(COLOUR_RE);
		}
		const systems = UNUSUAL_HAT_ROWS.map((row) => row.split("|")[2]);
		for (const effect of PET_EFFECTS.slice(1)) {
			expect(systems).toContain(effect);
		}
	});
});

describe("rollPetGenes", () => {
	test("every gene has one shown and two hidden values that can be stored", () => {
		for (const genes of many(200)) {
			expect(Object.keys(genes).sort()).toEqual([...PET_GENE_KEYS]);
			expect(isPetGenes(JSON.parse(JSON.stringify(genes)))).toBe(true);
		}
	});

	test("the same source gives the same pet", () => {
		expect(rollPetGenes(seeded(5), SPECIES)).toEqual(
			rollPetGenes(seeded(5), SPECIES)
		);
	});

	test("the ends of the source stay inside every list", () => {
		for (const value of [0, 0.999_999_999]) {
			const genes = rollPetGenes(() => value, SPECIES);
			expect(petSkins(SPECIES)).toContain(petSkin(genes, SPECIES));
			expect(petPerkKeys(genes).length).toBeGreaterThan(0);
			expect(petSize(genes, SPECIES)).toBeGreaterThanOrEqual(80);
			expect(petSize(genes, SPECIES)).toBeLessThanOrEqual(125);
		}
		expect(petRarity(rollPetGenes(() => 0, SPECIES))).toBe("Common");
		expect(petRarity(rollPetGenes(() => 0.999_999_999, SPECIES))).toBe(
			"Mythic"
		);
	});

	test("rarities come out about as often as their odds say", () => {
		const count = 20_000;
		const rolled = many(count).map(petRarity);
		expect(PET_RARITIES.reduce((sum, r) => sum + PET_RARITY_ODDS[r], 0)).toBe(
			1000
		);
		for (const rarity of PET_RARITIES) {
			const share = rolled.filter((one) => one === rarity).length / count;
			expect(Math.abs(share - PET_RARITY_ODDS[rarity] / 1000)).toBeLessThan(
				0.015
			);
		}
	});

	test("an egg with odds of its own gives what they say (#2001)", () => {
		const random = seeded(2001);
		const odds = {
			Common: 0,
			Epic: 0,
			Legendary: 400,
			Mythic: 600,
			Rare: 0,
			Uncommon: 0,
		};
		const count = 5000;
		const rolled = Array.from({ length: count }, () =>
			rollPetGenes(random, SPECIES, odds)
		);
		const mythics = rolled.filter((genes) => petRarity(genes) === "Mythic");
		expect(new Set(rolled.map(petRarity))).toEqual(
			new Set(["Legendary", "Mythic"])
		);
		expect(Math.abs(mythics.length / count - 0.6)).toBeLessThan(0.03);
	});

	test("the two perks of a pet differ, and each perk comes out", () => {
		const seen = new Set<string>();
		for (const genes of many(3000)) {
			const keys = petPerkKeys(genes);
			expect(keys.length).toBe(genes.perk2.shown === 0 ? 1 : 2);
			for (const key of keys) {
				seen.add(key);
			}
		}
		expect([...seen].sort()).toEqual([...PET_ROLLED_PERKS].sort());
	});

	test("no value holds a perk that does nothing yet, hidden ones too", () => {
		expect(PET_ROLLED_PERKS).not.toContain("wear");
		expect(PET_ROLLED_PERKS.length).toBe(PET_PERKS.length - 1);
		const wear = PET_PERKS.indexOf("wear") + 1;
		for (const { perk1, perk2 } of many(3000)) {
			const values = [perk1, perk2].flatMap((gene) => [
				gene.shown,
				...gene.hidden,
			]);
			expect(values).not.toContain(wear);
		}
	});

	test("effects and second perks come out as often as published", () => {
		const rolled = many(20_000);
		for (const [strength, rarity] of PET_RARITIES.entries()) {
			const same = rolled.filter((genes) => petRarity(genes) === rarity);
			const share = (key: "effect" | "perk2") =>
				(same.filter((genes) => genes[key].shown > 0).length / same.length) *
				100;
			// Mythics are few in 20 000 rolls: five spreads of a fair draw.
			const near = 250 / Math.sqrt(same.length);
			const { effectPct, secondPerkPct } = PET_ROLL_ODDS;
			expect(
				Math.abs(share("effect") - (effectPct[strength] ?? 0))
			).toBeLessThan(near);
			expect(
				Math.abs(share("perk2") - (secondPerkPct[strength] ?? 0))
			).toBeLessThan(near);
		}
	});

	test("a species' own size limits hold", () => {
		const random = seeded(3);
		const small = { ...SPECIES, size: { max: 104, min: 98 } };
		for (let at = 0; at < 200; at += 1) {
			const { size } = rollPetGenes(random, small);
			expect(size.shown).toBeGreaterThanOrEqual(98);
			expect(size.shown).toBeLessThanOrEqual(104);
		}
	});
});

describe("reading genes", () => {
	test("a pet without a gene is a plain one", () => {
		expect(petRarity({})).toBe("Common");
		expect(petMood({})).toBe("calm");
		expect(petEffect({})).toBe("");
		expect(petColour({}, SPECIES)).toBe("");
		expect(petSkin({}, SPECIES)).toBe(1);
		expect(petSize({}, SPECIES)).toBe(100);
		expect(petPerkKeys({})).toEqual([]);
	});

	test("values name places in the lists", () => {
		const genes = showing({
			colour: 1,
			effect: 1,
			mood: 2,
			perk1: 1,
			perk2: 3,
		});
		expect(petColour(genes, SPECIES)).toBe("FF6B6B");
		expect(petEffect(genes)).toBe("unusual_calmsnowfall_parent");
		expect(petMood(genes)).toBe("shy");
		expect(petPerkKeys(genes)).toEqual(["xp", "contracts"]);
	});

	test("a species that can't be tinted shows no colour", () => {
		const plain = { ...SPECIES, colourable: false };
		expect(petColour(showing({ colour: 1 }), plain)).toBe("");
	});

	test("the skin is the model's real number", () => {
		const skins = [0, 1, 2, 9].map((skin) =>
			petSkin(showing({ skin }), SPECIES)
		);
		expect(skins).toEqual([1, 0, 2, 1]);
	});

	test("a size outside the species' limits is moved to the nearest", () => {
		const near = { ...SPECIES, size: { max: 110, min: 90 } };
		expect(petSize(showing({ size: 125 }), near)).toBe(110);
		expect(petSize(showing({ size: 80 }), near)).toBe(90);
	});
});

describe("isPetGenes", () => {
	test("only known genes with one shown and two hidden whole numbers", () => {
		expect(isPetGenes({})).toBe(true);
		expect(isPetGenes(showing({ mood: 1 }))).toBe(true);
		for (const value of [
			null,
			[],
			"genes",
			{ wings: { hidden: [0, 0], shown: 1 } },
			{ mood: { hidden: [0], shown: 1 } },
			{ mood: { hidden: [0, 0] } },
			{ mood: { hidden: [0, 0], shown: 1.5 } },
			{ mood: { hidden: [0, -1], shown: 1 } },
			{ mood: null },
		]) {
			expect(isPetGenes(value)).toBe(false);
		}
	});
});
