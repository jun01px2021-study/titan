// Stats by attribute name (#1818): TF2's words, and which way is good.
import { describe, expect, test } from "bun:test";

import { attributeInfo } from "../mvm/catalog/attributes";
import hidden from "./hidden-attributes.json";
import { hiddenTone, namedStat, namedStatShape } from "./named-stats";
import ids from "./tf2-attribute-ids.json";
import table from "./tf2-attributes.json";

describe("namedStat", () => {
	test("good and bad come from the game, not from the sign", () => {
		expect(namedStat("damage bonus", "1.25")).toEqual({
			text: "+25% damage bonus",
			tone: "good",
		});
		expect(namedStat("Reload time decreased", "0.8")?.tone).toBe("good");
		expect(namedStat("damage penalty", "0.8")?.tone).toBe("bad");
	});

	test("random crits are off at 0 and normal at 1", () => {
		expect(namedStat("crit mod disabled", "0")).toEqual({
			text: "No random critical hits",
			tone: "bad",
		});
		expect(namedStat("crit mod disabled", "1")).toBeNull();
	});

	test("nothing for an empty box, a word or a name TF2 hides", () => {
		expect(namedStat("damage bonus", "")).toBeNull();
		expect(namedStat("damage bonus", "lots")).toBeNull();
		expect(namedStat("damage bonus HIDDEN", "2")).toBeNull();
	});

	test("has the words before there is a value", () => {
		expect(namedStatShape("damage bonus")?.text).toBe("+X% damage bonus");
	});
});

test("a hidden attribute is good in the direction that helps", () => {
	expect(hiddenTone("damage bonus HIDDEN", 2, 1)).toBe("good");
	expect(hiddenTone("damage bonus HIDDEN", 0.5, 1)).toBe("bad");
	expect(hiddenTone("fire rate bonus HIDDEN", 0.5, 1)).toBe("good");
	expect(hiddenTone("damage bonus HIDDEN", 1, 1)).toBe("plain");
	expect(hiddenTone("no such attribute", 5, 1)).toBe("plain");
});

test("every name is one of the game's, and every shown attribute has one", () => {
	const names = [...Object.keys(ids), ...Object.keys(hidden)];
	expect(names.filter((name) => !attributeInfo(name))).toEqual([]);
	expect(Object.values(ids).map(String).sort()).toEqual(
		Object.keys(table.attributes).sort()
	);
});
