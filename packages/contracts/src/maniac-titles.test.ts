// The Maniac titles (#779): the ones the issue names, their keys, and which
// mode of the game servers counts for which title.
import { describe, expect, test } from "bun:test";

import { GAME_MODES } from "./game-modes";
import {
	isActiveClass,
	isActiveMode,
	MANIAC_TITLES,
	maniacIdOfMode,
	maniacTitle,
	maniacTitleOfKey,
	maniacWhere,
	OVERALL_MANIAC_ID,
} from "./maniac-titles";
import { titleItemDescription } from "./title-item-info";
import { isTitleKey } from "./title-keys";

const RULE_ID = /^[a-z0-9-]{1,32}$/;

const nameOf = (id: string) => maniacTitle(id)?.name;

describe("the titles", () => {
	test("have the names the issue gives", () => {
		expect(nameOf(OVERALL_MANIAC_ID)).toBe("Titan Maniac");
		expect(nameOf("orange")).toBe("Orange Maniac");
		expect(nameOf("mvm")).toBe("MvM Maniac");
		expect(nameOf("freakfortress")).toBe("Freak Fortress Maniac");
		expect(nameOf("slender")).toBe("Slender Maniac");
		expect(nameOf("zombie")).toBe("Zombie Maniac");
		expect(nameOf("deathrun")).toBe("Deathrun Maniac");
		expect(nameOf("scout")).toBe("Scout Maniac");
	});

	test("one for each class", () => {
		const classes = MANIAC_TITLES.filter((title) => title.kind === "class");
		expect(classes).toHaveLength(9);
		expect(classes.every((title) => isActiveClass(title.id))).toBe(true);
	});

	test("every id and name is used once, every key is a title key", () => {
		const { length } = MANIAC_TITLES;
		expect(new Set(MANIAC_TITLES.map((title) => title.id)).size).toBe(length);
		expect(new Set(MANIAC_TITLES.map((title) => title.name)).size).toBe(length);
		for (const title of MANIAC_TITLES) {
			expect(title.id).toMatch(RULE_ID);
			expect(isTitleKey(title.key), title.key).toBe(true);
			expect(maniacTitleOfKey(title.key)).toBe(title);
		}
	});

	test("another title's key is not a Maniac title", () => {
		expect(maniacTitleOfKey("leaderboard.daily.gift-giver")).toBeNull();
		expect(maniacTitleOfKey("leaderboard.maniac.nobody")).toBeNull();
	});
});

describe("modes", () => {
	test("every mode has a title, the holiday modes have none", () => {
		for (const mode of GAME_MODES) {
			const id = maniacIdOfMode(mode.id);
			if (mode.id === "halloween" || mode.id === "winter") {
				expect(id).toBeNull();
			} else {
				expect(maniacTitle(id ?? "")?.kind, mode.id).toBe("mode");
			}
		}
	});

	test("both zombie modes are one title, x1000 is Orange", () => {
		expect(maniacIdOfMode("zombie-mod")).toBe("zombie");
		expect(maniacIdOfMode("super-zombie-fortress")).toBe("zombie");
		expect(maniacIdOfMode("slender-fortress")).toBe("slender");
		expect(maniacIdOfMode("x1000")).toBe("orange");
	});

	test("an unknown mode is not counted", () => {
		expect(isActiveMode("mvm")).toBe(true);
		expect(isActiveMode("orange")).toBe(true);
		expect(isActiveMode("no-such-mode")).toBe(false);
		expect(maniacIdOfMode("no-such-mode")).toBeNull();
		// A title's own id is not a mode the servers send.
		expect(isActiveMode("zombie")).toBe(false);
		expect(isActiveClass("saxton")).toBe(false);
		expect(isActiveClass("toString")).toBe(false);
	});
});

test("the item says how to get the title", () => {
	const where = MANIAC_TITLES.map(maniacWhere);
	expect(where[0]).toBe("on Titan's servers");
	expect(where).toContain("in MvM");
	expect(where).toContain("as Scout");
	for (const title of MANIAC_TITLES) {
		expect(titleItemDescription(title.key)).toContain(maniacWhere(title));
	}
});
