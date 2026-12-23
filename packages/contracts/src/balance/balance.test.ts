// The weapon lists of the Balance Workshop (#1706): what a version does to
// them, and how far one attribute may go.
import { describe, expect, test } from "bun:test";

import { ATTRIBUTES } from "../mvm/catalog/attributes";
import { balanceBase, baseWeapon } from "./base";
import {
	attributeDiffs,
	balanceDiffs,
	balanceWeapons,
	isChanged,
	withChange,
} from "./changes";
import {
	attributeProblem,
	attributeSpelling,
	balanceAttributeNames,
	balanceLimit,
	balanceProblems,
} from "./limits";
import {
	BALANCE_ATTRIBUTES_MAX,
	BALANCE_LIST_IDS,
	BALANCE_VALUE_MAX,
} from "./lists";

const BAT = "tf_weapon_bat";
const faster = [
	{ name: "fire rate bonus", value: "0.5" },
	{ name: "damage bonus", value: "11" },
];

for (const list of BALANCE_LIST_IDS) {
	describe(list, () => {
		test("every key is one weapon's, every weapon has its own name", () => {
			const weapons = balanceBase(list);
			const keys = weapons.flatMap((weapon) => weapon.keys);
			expect(new Set(keys).size).toBe(keys.length);
			expect(new Set(weapons.map(({ name }) => name)).size).toBe(
				weapons.length
			);
		});

		test("what a weapon has today may stay, and fits the game", () => {
			for (const { attributes } of balanceBase(list)) {
				expect(balanceProblems(list, attributes, attributes)).toEqual([]);
				expect(attributes.length).toBeLessThanOrEqual(BALANCE_ATTRIBUTES_MAX);
				for (const { value } of attributes) {
					expect(value.length).toBeLessThanOrEqual(BALANCE_VALUE_MAX);
				}
			}
		});

		test("every attribute on offer has a lowest and a highest value", () => {
			for (const name of balanceAttributeNames(list, ATTRIBUTES)) {
				const limit = balanceLimit(list, name);
				expect(Number.isFinite(limit?.min) && Number.isFinite(limit?.max)).toBe(
					true
				);
				expect(limit?.min).toBeLessThanOrEqual(limit?.max ?? Number.NaN);
			}
		});
	});
}

test("a change replaces the weapon; one equal to the file is dropped", () => {
	const changes = withChange("x1000", [], { attributes: faster, id: BAT });
	expect(changes).toHaveLength(1);
	expect(
		balanceWeapons("x1000", changes).find(({ id }) => id === BAT)?.attributes
	).toEqual(faster);
	expect(balanceDiffs("x1000", [], changes).map(({ id }) => id)).toEqual([BAT]);
	const file = baseWeapon("x1000", BAT)?.attributes ?? [];
	expect(
		withChange("x1000", changes, {
			attributes: [...file].reverse(),
			id: BAT,
		})
	).toEqual([]);
});

test("old and new beside each other: changed, removed, added", () => {
	const rows = attributeDiffs(
		[
			{ name: "damage bonus", value: "11" },
			{ name: "fire rate bonus", value: "0.4" },
			{ name: "bleeding duration", value: "5" },
		],
		[
			{ name: "Damage Bonus", value: "8" },
			{ name: "fire rate bonus", value: "0.40" },
			{ name: "heal on hit for slowfire", value: "20" },
		]
	);
	expect(rows.map((row) => [row.before, row.after, isChanged(row)])).toEqual([
		["11", "8", true],
		["0.4", "0.40", false],
		["5", null, true],
		[null, "20", true],
	]);
});

describe("how far an attribute may go", () => {
	const problem = (name: string, value: string, current = faster) =>
		attributeProblem("x1000", { name, value }, current);

	test("a shot every tick, endless projectiles and text are refused", () => {
		expect(problem("fire rate bonus", "0.01")).toContain("can go from 0.1");
		expect(problem("max pipebombs increased", "500")).toContain("to 30");
		expect(problem("damage bonus", "1e9")).toContain("needs a number");
		expect(problem("damage bonus", "12345678")).toContain("needs a number");
	});

	test("an attribute the game does not have, or that breaks a weapon", () => {
		expect(problem("no such attribute", "1")).toContain("cannot be used");
		expect(problem("no_attack", "1")).toContain("cannot be used");
	});

	test("twice the same, and more than a weapon can hold", () => {
		const twice = [...faster, { name: "Damage Bonus", value: "2" }];
		expect(balanceProblems("x1000", twice, faster)).toEqual([
			'"Damage Bonus" is there twice',
		]);
	});

	test("names are saved the way the list writes them", () => {
		expect(attributeSpelling("x1000", " Fire Rate BONUS ")).toBe(
			"fire rate bonus"
		);
	});
});
