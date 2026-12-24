// How an item was earned, in words (#1963): every kind has a line and a
// heading, names and numbers are told when known, and nothing is guessed.
import { describe, expect, test } from "bun:test";

import { foundGroup, foundHref, foundLine } from "./found-source";
import {
	ITEM_SOURCE_KINDS,
	readSource,
	sourceGroup,
	sourceHref,
	sourceKey,
	sourceKindOf,
	sourceLine,
} from "./item-source";
import { itemSourceSchema } from "./item-source-schema";

/** A sentence start, and no hole where a name or number is missing. */
const PLAIN = /^[A-Z](?!.*(undefined|null|NaN| $)).+$/;

describe("the wording of every kind", () => {
	for (const kind of ITEM_SOURCE_KINDS) {
		test(`${kind} says what the player did, with and without details`, () => {
			const full = { id: "a", kind, name: "Rocket Man", numbers: [3, 2] };
			for (const source of [{ kind }, full, { ...full, server: "MvM 1" }]) {
				expect(sourceLine(source)).toMatch(PLAIN);
				expect(sourceGroup(source)).toMatch(PLAIN);
				const href = sourceHref(source);
				expect(href === null || href.startsWith("/")).toBe(true);
				expect(itemSourceSchema.parse(source)).toEqual(source);
			}
		});
	}

	test("names the level, the contract, the challenge and the server", () => {
		expect(sourceLine({ kind: "level-up", numbers: [42] })).toBe(
			"Reached level 42"
		);
		expect(sourceLine({ kind: "level-up", numbers: [42, 40] })).toBe(
			"Reached levels 40 and 42"
		);
		expect(sourceLine({ kind: "level-up", numbers: [3, 4, 5, 6, 7, 57] })).toBe(
			"Reached levels 3 to 57"
		);
		expect(sourceGroup({ kind: "level-up", numbers: [42] })).toBe("Level 42");
		expect(sourceLine({ kind: "contract", name: "Rocket Man" })).toBe(
			"Finished the contract Rocket Man"
		);
		expect(sourceLine({ kind: "challenge", name: "Week 3" })).toBe(
			"Finished the challenge Week 3"
		);
		expect(sourceLine({ kind: "loot", server: "Dodgeball 1" })).toBe(
			"Found while playing on Dodgeball 1"
		);
		const overtime = { kind: "community-overtime" as const, numbers: [3, 2] };
		expect(sourceLine(overtime)).toBe(
			"Reached Overtime stage 2 of the community contract of week 3"
		);
		expect(sourceGroup(overtime)).toBe("Community contract, Overtime stage 2");
		// A contract is not about where it was handed in.
		expect(sourceLine({ kind: "contract", server: "Dodgeball 1" })).toBe(
			"Finished a contract"
		);
	});
});

describe("what a record says", () => {
	test("an activity gives its kind, an unknown one gives nothing", () => {
		expect(sourceKindOf("level-up")).toBe("level-up");
		expect(sourceKindOf("robot-head-giant")).toBe("robot-head");
		expect(sourceKindOf("game")).toBeNull();
		expect(sourceKindOf("something-new")).toBeNull();
		expect(sourceKindOf(null)).toBeNull();
	});

	test("a stored source keeps what is set and drops a kind it does not know", () => {
		expect(
			readSource({
				id: null,
				kind: "contract",
				name: "Rocket Man",
				numbers: [],
			})
		).toEqual({ kind: "contract", name: "Rocket Man" });
		expect(readSource({ kind: "something-new" })).toBeNull();
		expect(readSource(null)).toBeNull();
	});

	test("two sources are the same only when all of it matches", () => {
		const level = (n: number) => sourceKey({ kind: "level-up", numbers: [n] });
		expect(level(42)).toBe(level(42));
		expect(level(42)).not.toBe(level(43));
		expect(sourceKey(null)).toBe("");
	});
});

describe("the words of a waiting item", () => {
	test("a gift names its sender and never what somebody did for it", () => {
		const gift = {
			earned: { kind: "contract" as const, name: "Rocket Man" },
			from: "Dana",
			method: "gift" as const,
		};
		expect(foundLine(gift)).toBe("Gift from Dana");
		expect(foundGroup(gift)).toBe("Gift from Dana");
		expect(foundHref(gift)).toBeNull();
		expect(foundLine({ ...gift, from: null })).not.toContain("Rocket Man");
	});

	test("an item without a source keeps the general line", () => {
		expect(foundLine({ earned: null, from: null, method: "reward" })).toBe(
			"A reward"
		);
	});
});
