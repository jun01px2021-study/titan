// The rules of breeding (#2017): which two pets can have young, what it costs
// and what the young can be. How long they rest is in ./rest. The screen before
// paying, the docs and the server's roll all read these numbers, so they can't
// differ.
//
// Breeding must give fewer pets than eggs do. An active player finds about one
// egg every two days (#2001). A player can have one bred egg at a time and it
// takes three days, so breeding gives one pet in three days at the very most.
//
// Pure data and functions, no zod: web, native and the server import this file.
import { isBabyPet } from "./age";
import { type PetHunger, petHunger } from "./care";
import type { PetGender } from "./gender";
import {
	PET_GENE_KEYS,
	PET_RARITIES,
	PET_RARITY_ODDS,
	type PetGene,
	type PetGeneKey,
	type PetGenes,
	type PetRarity,
	petRarity,
	type RandomSource,
	rollPetGenes,
} from "./genes";
import { isRestingPet, PET_LITTER_LIMIT } from "./rest";
import type { PetSpecies } from "./species";
import { UNUSUAL_PET_CHANCE_PCT } from "./unusual";

/** Bred eggs a player can have at a time. */
export const PET_BREEDING_AT_ONCE = 1;

/** Hours until a bred egg can hatch. It counts on when the page is closed. */
export const PET_BREEDING_HOURS = 72;

/**
 * What each parent adds to the price, in cents, by its rarity. Two parents of
 * one rarity cost about what the eggs for such a pet cost: two Legendary ones
 * $2,000 for a chance of about a half, eggs $4,167 for each one that hatches.
 */
export const PET_BREEDING_FEES: Readonly<Record<PetRarity, number>> = {
	Common: 5000,
	Epic: 40_000,
	Legendary: 100_000,
	Mythic: 400_000,
	Rare: 17_500,
	Uncommon: 10_000,
};

/** How many in a hundred genes of a young are new ones, from neither parent. */
export const PET_MUTATION_PCT = 2;

/**
 * Chance in percent of an Unusual young, by how many of its parents are. An
 * Unusual pet has less than one Unusual young in its life on average, so they
 * stay rare.
 */
export const PET_BRED_UNUSUAL_PCT = [UNUSUAL_PET_CHANCE_PCT, 5, 10] as const;

/** How many in a hundred Unusual young of an Unusual parent have its effect. */
export const PET_SAME_EFFECT_PCT = 50;

const HOUR_MS = 3_600_000;

/* -------------------------------- who can --------------------------------- */

/** What the rules need to know of a pet. */
export interface PetParent {
	/** How full it is, 0 to 100 (./care). */
	food: number;
	gender: PetGender;
	/** When it is an adult; absent for a pet from before ages (./age). */
	grownAt?: Date | null;
	/** Litters it had. */
	litters: number;
	/** Item serials of its own parents. */
	parents: readonly number[];
	/** When it can breed again; absent when it never did. */
	restsUntil?: Date | null;
	/** Its item serial. */
	serial: number;
}

/** Why one pet can't breed now, the most lasting reason first. */
export const PET_NOT_READY = [
	"LITTER_LIMIT",
	"BABY",
	"RESTING",
	"NOT_FED",
] as const;
export type PetNotReady = (typeof PET_NOT_READY)[number];

/** Why two pets can't have young, whatever they eat and however long they wait. */
export const PET_NO_PAIR = ["SAME_PET", "SAME_GENDER", "RELATED"] as const;
export type PetNoPair = (typeof PET_NO_PAIR)[number];

/** Why this pet can't breed at `now`, or null when it can. */
export function petNotReady(pet: PetParent, now: Date): PetNotReady | null {
	const hunger: PetHunger = petHunger(pet.food);
	const reasons: Record<PetNotReady, boolean> = {
		BABY: isBabyPet(pet.grownAt, now),
		LITTER_LIMIT: pet.litters >= PET_LITTER_LIMIT,
		NOT_FED: hunger !== "fed",
		RESTING: isRestingPet(pet.restsUntil, now),
	};
	return PET_NOT_READY.find((reason) => reasons[reason]) ?? null;
}

/** Parent and young, or two with a parent in common. */
export const arePetsRelated = (
	a: Pick<PetParent, "parents" | "serial">,
	b: Pick<PetParent, "parents" | "serial">
): boolean =>
	a.parents.includes(b.serial) ||
	b.parents.includes(a.serial) ||
	a.parents.some((serial) => b.parents.includes(serial));

/** Why these two can never have young, or null when they can. */
export function petNoPair(a: PetParent, b: PetParent): PetNoPair | null {
	if (a.serial === b.serial) {
		return "SAME_PET";
	}
	if (a.gender === b.gender) {
		return "SAME_GENDER";
	}
	return arePetsRelated(a, b) ? "RELATED" : null;
}

/* ------------------------------ price and time ----------------------------- */

/** The price of a litter of these two, in cents. */
export const petBreedingPrice = (a: PetGenes, b: PetGenes): number =>
	PET_BREEDING_FEES[petRarity(a)] + PET_BREEDING_FEES[petRarity(b)];

/** When an egg paid at `now` can hatch. */
export const petEggReadyAt = (now: Date): Date =>
	new Date(now.getTime() + PET_BREEDING_HOURS * HOUR_MS);

/* -------------------------------- the young -------------------------------- */

/** A parent as the roll sees it. */
export interface PetGeneParent {
	genes: PetGenes;
	species: PetSpecies;
	/** Its Unusual effect; absent for none. */
	unusual?: number | null;
}

type Pair = readonly [PetGeneParent, PetGeneParent];

const NO_GENE: PetGene = { hidden: [0, 0], shown: 0 };

const chance = (random: RandomSource, percent: number): boolean =>
	random() * 100 < percent;

/** One of the two, each as likely. */
const either = <T>(random: RandomSource, [a, b]: readonly [T, T]): T =>
	random() < 0.5 ? a : b;

/** What a parent hands on: half the time what shows, else one of the hidden. */
const handedOn = (random: RandomSource, gene: PetGene = NO_GENE): number =>
	either(random, [gene.shown, either(random, gene.hidden)]);

/** The species of the young: that of one of its parents. */
export const rollYoungSpecies = (
	random: RandomSource,
	[a, b]: Pair
): PetSpecies => either(random, [a.species, b.species]);

/**
 * The genes of a young of `species`. What shows comes from one parent, and so
 * does each hidden value; seldom what shows is new, rolled like that of an egg.
 */
export function rollYoungGenes(
	random: RandomSource,
	[a, b]: Pair,
	species: PetSpecies
): Required<PetGenes> {
	const fresh = rollPetGenes(random, species);
	const geneOf = (key: PetGeneKey): PetGene => {
		const values: [number, number] = [
			handedOn(random, a.genes[key]),
			handedOn(random, b.genes[key]),
		];
		const [shown, other] = either(random, [
			values,
			[values[1], values[0]] as [number, number],
		]);
		const parent = either(random, [a, b]);
		return {
			hidden: [other, handedOn(random, parent.genes[key])],
			shown: chance(random, PET_MUTATION_PCT) ? fresh[key].shown : shown,
		};
	};
	return Object.fromEntries(
		PET_GENE_KEYS.map((key) => [key, geneOf(key)])
	) as unknown as Required<PetGenes>;
}

const unusualOf = (pair: Pair): number[] =>
	pair.flatMap(({ unusual }) => unusual ?? []);

/** The chance in percent that the young of these two is Unusual. */
export const youngUnusualPct = (pair: Pair): number =>
	PET_BRED_UNUSUAL_PCT[unusualOf(pair).length] ?? UNUSUAL_PET_CHANCE_PCT;

/**
 * The Unusual effect of the young, or undefined for none. `anyEffect` picks one
 * of all effects a pet can have (./unusual-list, which only the server loads).
 */
export function rollYoungUnusual(
	random: RandomSource,
	pair: Pair,
	anyEffect: () => number | undefined
): number | undefined {
	if (!chance(random, youngUnusualPct(pair))) {
		return;
	}
	const effects = unusualOf(pair);
	const inherits = effects.length > 0 && chance(random, PET_SAME_EFFECT_PCT);
	return inherits
		? effects[
				Math.min(effects.length - 1, Math.floor(random() * effects.length))
			]
		: anyEffect();
}

/* --------------------------------- the odds -------------------------------- */

/** The chance that a parent hands on a strength gene of this rarity. */
function strengthShare({ genes }: PetGeneParent, strength: number): number {
	const { hidden, shown } = genes.strength ?? NO_GENE;
	const matches = hidden.filter((value) => value === strength).length;
	return (shown === strength ? 0.5 : 0) + matches * 0.25;
}

/** The chance in percent of each rarity of the young, exactly as it is rolled. */
export function youngRarityPct([a, b]: Pair): Record<PetRarity, number> {
	const total = PET_RARITIES.reduce((sum, r) => sum + PET_RARITY_ODDS[r], 0);
	const entries = PET_RARITIES.map((rarity, strength) => {
		const handed =
			(strengthShare(a, strength) + strengthShare(b, strength)) / 2;
		const fresh = PET_RARITY_ODDS[rarity] / total;
		return [
			rarity,
			(100 - PET_MUTATION_PCT) * handed + PET_MUTATION_PCT * fresh,
		] as const;
	});
	return Object.fromEntries(entries) as Record<PetRarity, number>;
}
