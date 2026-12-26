import { describe, expect, test } from "bun:test";

import {
	arePetsRelated,
	PET_BRED_UNUSUAL_PCT,
	PET_BREEDING_AT_ONCE,
	PET_BREEDING_FEES,
	PET_BREEDING_HOURS,
	PET_MUTATION_PCT,
	type PetGeneParent,
	type PetParent,
	petBreedingPrice,
	petEggReadyAt,
	petNoPair,
	petNotReady,
	rollYoungGenes,
	rollYoungSpecies,
	rollYoungUnusual,
	youngRarityPct,
	youngUnusualPct,
} from "./breeding";
import {
	isPetGenes,
	PET_GENE_KEYS,
	PET_RARITIES,
	type PetGenes,
	petRarity,
	petSize,
	type RandomSource,
	rollPetGenes,
} from "./genes";
import {
	PET_LITTER_LIMIT,
	PET_REST_DAYS,
	petLittersText,
	petRestsUntil,
} from "./rest";
import { PET_SIZE_LIMITS, type PetSpecies } from "./species";

const NOW = new Date("2027-01-10T12:00:00Z");
const DAY_MS = 86_400_000;
const later = (days: number): Date => new Date(NOW.getTime() + days * DAY_MS);

const species = (id: number, more: Partial<PetSpecies> = {}): PetSpecies => ({
	colourable: true,
	favourite: "bread",
	id,
	name: `Test ${id}`,
	size: PET_SIZE_LIMITS,
	skin: 0,
	skins: 3,
	...more,
});

/** The same numbers on every run (a small linear generator). */
function seeded(seed: number): RandomSource {
	let state = seed;
	return () => {
		state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
		return state / 4_294_967_296;
	};
}

const pet = (more: Partial<PetParent> = {}): PetParent => ({
	food: 100,
	gender: "female",
	litters: 0,
	parents: [],
	serial: 1,
	...more,
});
const mate = (more: Partial<PetParent> = {}): PetParent =>
	pet({ gender: "male", serial: 2, ...more });

const strength = (shown: number, hidden: [number, number]): PetGenes => ({
	strength: { hidden, shown },
});

describe("which pet can breed (#2017)", () => {
	test("a fed adult can", () => {
		expect(petNotReady(pet(), NOW)).toBeNull();
		expect(petNotReady(pet({ grownAt: NOW, restsUntil: NOW }), NOW)).toBeNull();
	});

	test("each reason it can't", () => {
		expect(petNotReady(pet({ grownAt: later(1) }), NOW)).toBe("BABY");
		expect(petNotReady(pet({ restsUntil: later(1) }), NOW)).toBe("RESTING");
		expect(petNotReady(pet({ food: 50 }), NOW)).toBe("NOT_FED");
		expect(petNotReady(pet({ litters: PET_LITTER_LIMIT }), NOW)).toBe(
			"LITTER_LIMIT"
		);
	});

	test("the most lasting reason is the one a player reads", () => {
		const tired = { food: 0, restsUntil: later(1) };
		expect(petNotReady(pet(tired), NOW)).toBe("RESTING");
		expect(petNotReady(pet({ ...tired, litters: 99 }), NOW)).toBe(
			"LITTER_LIMIT"
		);
	});
});

describe("which two can have young", () => {
	test("a female and a male that are not family, either way round", () => {
		expect(petNoPair(pet(), mate())).toBeNull();
		expect(petNoPair(mate(), pet())).toBeNull();
	});

	test("not one pet twice, and not two of one gender", () => {
		expect(petNoPair(pet(), pet())).toBe("SAME_PET");
		expect(petNoPair(pet(), mate({ gender: "female" }))).toBe("SAME_GENDER");
	});

	test("no parents, no young, no full or half siblings", () => {
		expect(petNoPair(pet({ parents: [2, 9] }), mate())).toBe("RELATED");
		expect(petNoPair(pet(), mate({ parents: [9, 1] }))).toBe("RELATED");
		expect(petNoPair(pet({ parents: [7, 8] }), mate({ parents: [8, 7] }))).toBe(
			"RELATED"
		);
		expect(petNoPair(pet({ parents: [7, 8] }), mate({ parents: [6, 7] }))).toBe(
			"RELATED"
		);
		expect(arePetsRelated(pet({ parents: [5, 6] }), mate())).toBe(false);
	});
});

describe("price, rest and limit", () => {
	test("both parents pay by their rarity; two Common ones cost an egg", () => {
		const common = strength(0, [5, 5]);
		expect(petBreedingPrice(common, common)).toBe(10_000);
		expect(petBreedingPrice(common, strength(4, [0, 0]))).toBe(105_000);
		const fees = PET_RARITIES.map((rarity) => PET_BREEDING_FEES[rarity]);
		expect([...fees].sort((a, b) => a - b)).toEqual(fees);
	});

	test("the rest grows with each litter and ends with the last", () => {
		const rests = PET_REST_DAYS.map((_, litters) =>
			petRestsUntil(litters, NOW)?.getTime()
		);
		expect(rests).toEqual(PET_REST_DAYS.map((days) => later(days).getTime()));
		expect([...PET_REST_DAYS].sort((a, b) => a - b)).toEqual([
			...PET_REST_DAYS,
		]);
		expect(petRestsUntil(PET_LITTER_LIMIT - 1, NOW)).toBeNull();
	});

	test("a card says how many litters it had and until when it rests", () => {
		expect(petLittersText(0, null, NOW)).toBe("");
		expect(petLittersText(2, later(4), NOW)).toBe(
			"2 of 5, rests until 14 January"
		);
		expect(petLittersText(2, NOW, NOW)).toBe("2 of 5");
		expect(petLittersText(5, null, NOW)).toBe("5 of 5");
	});

	test("a parent still rests when the egg is ready", () => {
		expect(petEggReadyAt(NOW)).toEqual(later(3));
		expect(PET_REST_DAYS[0] * 24).toBeGreaterThan(PET_BREEDING_HOURS);
	});

	test("the busiest breeder gets fewer pets than an active player finds eggs", () => {
		// 33 eggs a day for 71 active players: the expected number of #2001.
		const found = 33 / 71;
		const bred = (PET_BREEDING_AT_ONCE * 24) / PET_BREEDING_HOURS;
		expect(bred).toBeLessThan(found);
	});

	test("Unusual pets do not grow in number by breeding", () => {
		const [, one, two] = PET_BRED_UNUSUAL_PCT;
		expect((one / 100) * PET_LITTER_LIMIT).toBeLessThan(1);
		expect(((two / 100) * PET_LITTER_LIMIT) / 2).toBeLessThan(1);
	});
});

describe("the young", () => {
	const cat = species(1);
	const dog = species(2, { colourable: false, skins: 1 });
	const roll = seeded(2017);
	const pair: readonly [PetGeneParent, PetGeneParent] = [
		{ genes: rollPetGenes(roll, cat), species: cat },
		{ genes: rollPetGenes(roll, dog), species: dog },
	];

	test("it is of the species of one parent, half and half", () => {
		const count = 10_000;
		const cats = Array.from({ length: count }, () =>
			rollYoungSpecies(roll, pair)
		).filter(({ id }) => id === cat.id).length;
		expect(Math.abs(cats / count - 0.5)).toBeLessThan(0.02);
	});

	test("its genes can be stored, and nearly all are those of its parents", () => {
		let fresh = 0;
		const count = 5000;
		for (let at = 0; at < count; at += 1) {
			const genes = rollYoungGenes(roll, pair, cat);
			expect(isPetGenes(JSON.parse(JSON.stringify(genes)))).toBe(true);
			expect(petSize(genes, cat)).toBeGreaterThanOrEqual(cat.size.min);
			for (const key of PET_GENE_KEYS) {
				const known = pair.flatMap(({ genes: { [key]: gene } }) =>
					gene ? [gene.shown, ...gene.hidden] : []
				);
				expect(known).toContain(genes[key].hidden[0]);
				expect(known).toContain(genes[key].hidden[1]);
				fresh += known.includes(genes[key].shown) ? 0 : 1;
			}
		}
		const share = (fresh * 100) / (count * PET_GENE_KEYS.length);
		expect(fresh).toBeGreaterThan(0);
		expect(share).toBeLessThanOrEqual(PET_MUTATION_PCT);
	});

	test("a parent without genes, like an adopted pet, hands on nothing special", () => {
		const plain: PetGeneParent = { genes: {}, species: cat };
		const genes = rollYoungGenes(() => 0.4, [plain, plain], cat);
		for (const key of PET_GENE_KEYS) {
			expect(genes[key]).toEqual({ hidden: [0, 0], shown: 0 });
		}
	});

	test("the rarities come out as often as the shown odds say", () => {
		const both: readonly [PetGeneParent, PetGeneParent] = [
			{ genes: strength(4, [2, 0]), species: cat },
			{ genes: strength(1, [5, 1]), species: cat },
		];
		const odds = youngRarityPct(both);
		const sum = PET_RARITIES.reduce((all, rarity) => all + odds[rarity], 0);
		expect(sum).toBeCloseTo(100, 9);
		// A quarter shown by the first parent, and the few new genes.
		expect(odds.Legendary).toBeCloseTo(24.5 + 0.048, 9);
		const count = 40_000;
		const rolled = Array.from({ length: count }, () =>
			petRarity(rollYoungGenes(roll, both, cat))
		);
		for (const rarity of PET_RARITIES) {
			const share =
				(rolled.filter((one) => one === rarity).length * 100) / count;
			expect(Math.abs(share - odds[rarity])).toBeLessThan(1.5);
		}
	});
});

describe("an Unusual young", () => {
	const cat = species(1);
	const parent = (unusual?: number): PetGeneParent => ({
		genes: {},
		species: cat,
		unusual,
	});
	const ANY = 999;

	test("the chance grows with each Unusual parent", () => {
		expect(youngUnusualPct([parent(), parent()])).toBe(1);
		expect(youngUnusualPct([parent(33), parent()])).toBe(5);
		expect(youngUnusualPct([parent(33), parent(34)])).toBe(10);
	});

	test("it has the effect of a parent or any other, half and half", () => {
		const random = seeded(1949);
		const count = 60_000;
		const effects = Array.from({ length: count }, () =>
			rollYoungUnusual(random, [parent(33), parent(34)], () => ANY)
		);
		const share = (effect: number | undefined): number =>
			(effects.filter((one) => one === effect).length * 100) / count;
		expect(Math.abs(share(undefined) - 90)).toBeLessThan(1);
		expect(Math.abs(share(ANY) - 5)).toBeLessThan(0.75);
		expect(Math.abs(share(33) - 2.5)).toBeLessThan(0.75);
		expect(Math.abs(share(34) - 2.5)).toBeLessThan(0.75);
	});

	test("two plain parents never hand on an effect of their own", () => {
		expect(
			rollYoungUnusual(
				() => 0,
				[parent(), parent()],
				() => ANY
			)
		).toBe(ANY);
		expect(
			rollYoungUnusual(
				() => 0.5,
				[parent(), parent()],
				() => ANY
			)
		).toBeUndefined();
	});
});
