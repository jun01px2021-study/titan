/// <reference types="bun" />
// Breeding (#2017): why a pet can't breed, what a litter can be, the egg that
// waits, and the family a pet's page shows.
import { describe, expect, test } from "bun:test";
import type { OwnPet } from "@hype/contracts/pets/api";
import type {
	BredEgg,
	FamilyPet,
	PetBreedingOddsResponse,
} from "@hype/contracts/pets/breeding-api";
import type { ReactNode } from "react";

import {
	allSwitches,
	renderWithSwitches,
} from "@/lib/testing/render-with-switches";

import { FamilyTreeView } from "../family-tree";
import { BredEggCard } from "./bred-egg-card";
import { BreedingOdds } from "./breeding-odds";
import { blockedBy, ownReason, whyNot } from "./breeding-words";
import { ParentSlot } from "./parent-slot";

const NOW = "2026-12-26T12:00:00.000Z";
const LATER = "2026-12-30T12:00:00.000Z";

const pet = (over: Partial<OwnPet> = {}): OwnPet => ({
	born: "2026-12-01T00:00:00.000Z",
	colour: "",
	earnedTitles: [],
	effect: "",
	equipped: false,
	favourite: false,
	favouriteFood: "sandvich",
	food: 100,
	gender: "female",
	generation: 1,
	grownAt: null,
	hunger: "fed",
	id: "rex",
	item: {
		description: "",
		function: "",
		image: "",
		itemId: "6b17c15cc0fdef37b62cd290",
		legacyId: null,
		limited: false,
		name: "Seal",
		price: 0,
		quality: "Rare",
		sale: 0,
		type: "Pet",
	},
	level: 4,
	litters: 0,
	mood: "playful",
	name: "Rex",
	nextLevelXp: null,
	parents: [],
	perks: [],
	perksNow: [],
	rarity: "Rare",
	restsUntil: null,
	serial: 12_045,
	size: 100,
	skin: 0,
	species: 1,
	speciesName: "Seal",
	title: null,
	unusual: null,
	xp: 0,
	...over,
});

const relative = (over: Partial<FamilyPet> = {}): FamilyPet => ({
	colour: "",
	gender: "female",
	generation: 1,
	name: "",
	rarity: "Rare",
	serial: 7,
	size: 100,
	species: 1,
	speciesName: "Seal",
	unusual: null,
	...over,
});

const html = (node: ReactNode) => renderWithSwitches(node, allSwitches(true));

/** A shared `Button` that is off keeps focus, so it is never natively disabled. */
const OFF = 'aria-disabled="true"';

describe("why a pet can't breed", () => {
	test("is nothing for a fed adult that does not rest", () => {
		expect(ownReason(pet(), new Date(NOW))).toBeNull();
	});

	test("names the day it can again", () => {
		const baby = pet({ grownAt: LATER });
		expect(ownReason(baby, new Date(NOW))).toBe("BABY");
		expect(whyNot("BABY", baby)).toBe("A baby until 30 December");
		const tired = pet({ litters: 1, restsUntil: LATER });
		expect(ownReason(tired, new Date(NOW))).toBe("RESTING");
		expect(whyNot("RESTING", tired)).toBe("Rests until 30 December");
	});

	test("lets a hungry pet be picked, to feed it", () => {
		const hungry = pet({ food: 40 });
		expect(ownReason(hungry, new Date(NOW))).toBe("NOT_FED");
		expect(blockedBy("NOT_FED", hungry)).toBeNull();
		expect(blockedBy("LITTER_LIMIT", hungry)).toBe("Had all of its 5 litters");
		expect(blockedBy(null, hungry)).toBeNull();
	});

	test("stands under the pet, with its food when it is hungry", () => {
		const slot = (reason: "NOT_FED" | null) =>
			html(
				<ParentSlot
					foods={[]}
					onPick={() => undefined}
					own={pet({ food: 40 })}
					reason={reason}
					title="First pet"
				>
					Nobody
				</ParentSlot>
			);
		expect(slot("NOT_FED")).toContain("Hungry, feed it first");
		expect(slot("NOT_FED")).toContain("40%");
		expect(slot(null)).not.toContain("feed it first");
		expect(slot(null)).not.toContain("Nobody");
		expect(slot(null)).toContain("♀ Female, Rare Seal");
	});
});

test("the odds of a litter name every chance and how long each parent rests", () => {
	const odds: PetBreedingOddsResponse = {
		hours: 72,
		mutationPct: 2,
		price: 35_000,
		rarities: [
			{ chancePct: 60, rarity: "Common" },
			{ chancePct: 40, rarity: "Rare" },
		],
		restDays: [4, null],
		species: [
			{ chancePct: 50, id: 1, name: "Seal" },
			{ chancePct: 50, id: 2, name: "Duck" },
		],
		unusualPct: 5,
	};
	const text = html(<BreedingOdds names={["Rex", "Bob"]} odds={odds} />);
	for (const part of ["60%", "40%", "Seal", "Duck", "5%", "2%"]) {
		expect(text).toContain(part);
	}
	expect(text).toContain("Rex rests for 4 days after it.");
	expect(text).toContain("It is the last litter of Bob.");
});

describe("the egg of two pets", () => {
	const egg: BredEgg = {
		id: "egg",
		paidAt: NOW,
		parents: [
			relative({ name: "Rex", serial: 7 }),
			relative({ gender: "male", serial: 8, speciesName: "Duck" }),
		],
		price: 35_000,
		readyAt: LATER,
	};
	const card = (readyAt: string) =>
		html(
			<BredEggCard
				egg={{ ...egg, readyAt }}
				now={NOW}
				onHatched={() => undefined}
			/>
		);

	test("shows its parents and waits", () => {
		const text = card(LATER);
		expect(text).toContain("Your egg hatches in");
		expect(text).toContain('href="/item/7"');
		expect(text).toContain('href="/item/8"');
		expect(text).toContain(OFF);
	});

	test("can be hatched when its time is over", () => {
		const text = card(NOW);
		expect(text).toContain("Your egg is ready");
		expect(text).not.toContain(OFF);
	});
});

describe("the family tree", () => {
	test("is not there for a pet without a family", () => {
		expect(html(<FamilyTreeView parents={[]} young={[]} />)).toBe("");
	});

	test("shows parents with their parents, and the young", () => {
		const text = html(
			<FamilyTreeView
				parents={[
					{
						parents: [relative({ serial: 1 }), relative({ serial: 2 })],
						pet: relative({ name: "Rex", serial: 3 }),
					},
					{ parents: [], pet: relative({ serial: 4 }) },
				]}
				young={[relative({ serial: 5 })]}
			/>
		);
		for (const serial of [1, 2, 3, 4, 5]) {
			expect(text).toContain(`href="/item/${serial}"`);
		}
		expect(text.match(/Its parents/g)).toHaveLength(1);
		expect(text).toContain("Young");
	});
});
