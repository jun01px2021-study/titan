// Run: bun test src/event-effects.test.ts
import { expect, test } from "bun:test";

import {
	eventEffectOf,
	eventEffects,
	SUPPLY_MULTIPLIERS,
	supplyTag,
	withEffectTag,
} from "./event-effects";

test("a tag switches on one effect, in any case", () => {
	expect(eventEffectOf(" All-Crits ")?.kind).toBe("allCrits");
	expect(eventEffectOf("armageddon")?.kind).toBe("armageddon");
	expect(eventEffectOf("boss-fight")?.kind).toBe("bossFight");
	for (const multiplier of SUPPLY_MULTIPLIERS) {
		expect(eventEffectOf(supplyTag(multiplier))).toMatchObject({
			kind: "supply",
			multiplier,
		});
	}
});

test("other tags switch on nothing", () => {
	for (const tag of ["", "raid", "supply", "supply-x1", "supply-x9", "crits"]) {
		expect(eventEffectOf(tag)).toBeNull();
	}
});

test("an event has each effect once, the strongest", () => {
	const effects = eventEffects(["supply-x2", "mge", "supply-x4", "all-crits"]);
	expect(effects.map((e) => e.tag)).toEqual(["supply-x4", "all-crits"]);
});

test("setting an effect keeps every other tag", () => {
	const tags = ["mge", "Supply-X2", "armageddon"];
	expect(withEffectTag(tags, "supply", "supply-x5")).toEqual([
		"mge",
		"armageddon",
		"supply-x5",
	]);
	expect(withEffectTag(tags, "supply", null)).toEqual(["mge", "armageddon"]);
});
