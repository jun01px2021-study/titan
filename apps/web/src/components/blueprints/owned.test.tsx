/// <reference types="bun" />
// A recipe says whether the player has its blueprint, and where it drops when
// they have none (#1895).
import { describe, expect, test } from "bun:test";
import type { Blueprint, OwnedItem } from "@hype/contracts/blueprints";

import { renderWithSwitches } from "@/lib/testing/render-with-switches";

import { BlueprintCard } from "./blueprint-card";
import { craftableTimes, needsOf } from "./fill";
import { blueprintItemOf, ownedBlueprints, ownedFirst } from "./owned";
import { ITEMS } from "./sample-blueprints";
import { bp, own } from "./test-kit";

const PLAN = {
	...ITEMS.blade,
	itemId: "plan",
	name: "Forge Blueprint",
	type: "Blueprint",
};
const free = bp("legendary-forge");
const recipe: Blueprint = {
	...free,
	id: "planned",
	inputs: [
		{ count: 1, id: "blueprint", item: PLAN, match: { itemId: PLAN.itemId } },
		{ count: 1, id: "part", match: { quality: ITEMS.dna.quality } },
	],
	name: "Planned",
};

const card = (inventory: OwnedItem[] | null) =>
	renderWithSwitches(
		<BlueprintCard
			blueprint={recipe}
			onOpen={() => undefined}
			status={
				inventory && {
					limit: null,
					needs: needsOf(recipe, inventory),
					owned: ownedBlueprints(recipe, inventory),
					times: craftableTimes(recipe, inventory),
				}
			}
		/>,
		null
	);

describe("the blueprint of a recipe", () => {
	test("is the row that asks for one", () => {
		expect(blueprintItemOf(recipe)?.name).toBe("Forge Blueprint");
		expect(blueprintItemOf(free)).toBeUndefined();
		expect(ownedBlueprints(free, [own(PLAN)])).toBeNull();
	});

	test("counts locked copies too", () => {
		const inventory = [own(PLAN), own(PLAN, { favourite: true })];
		expect(ownedBlueprints(recipe, inventory)).toBe(2);
		expect(ownedBlueprints(recipe, [own(ITEMS.dna)])).toBe(0);
	});

	test("the ones the player has come first", () => {
		const other = {
			...recipe,
			id: "other",
			inputs: recipe.inputs.map((input) =>
				input.item
					? {
							...input,
							item: { ...PLAN, itemId: "other" },
							match: { itemId: "other" },
						}
					: input
			),
		};
		const order = (inventory: OwnedItem[]) =>
			ownedFirst([other, recipe], inventory).map(({ id }) => id);
		expect(order([own(PLAN)])).toEqual(["planned", "other"]);
		expect(order([])).toEqual(["other", "planned"]);
	});
});

describe("the card of a recipe", () => {
	test("with its blueprint says how many the player has", () => {
		const html = card([own(PLAN), own(PLAN), own(ITEMS.dna)]);
		expect(html).toContain("You have 2 blueprints");
		expect(html).toContain("You have everything");
		expect(html).not.toContain("The blueprint drops");
	});

	test("without it says where it drops and links to the Market", () => {
		for (const inventory of [[own(ITEMS.dna)], null]) {
			const html = card(inventory);
			expect(html).toContain("The blueprint drops while you play");
			expect(html).toContain('href="/market/plan"');
		}
	});
});
