/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import type { ModPart } from "./gamebanana";
import {
	canInstall,
	configCount,
	pickOne,
	questionChecks,
	tick,
} from "./mod-question";

const part = (id: string, patch: Partial<ModPart> = {}): ModPart => ({
	configs: 0,
	conflicts: [],
	files: 4,
	id,
	name: id.toUpperCase(),
	overlaps: [],
	size: 100,
	turnsOff: [],
	...patch,
});

const LOOKS = [
	part("red", { overlaps: ["blue"] }),
	part("blue", { overlaps: ["red"] }),
];
const KEY = "gamebanana-5";

describe("picking", () => {
	test("looks that replace each other are picked one at a time", () => {
		expect(pickOne(LOOKS)).toBe(true);
		expect(tick(LOOKS, ["red"], "blue", true)).toEqual(["blue"]);
	});

	test("others go in together, in the order of the list", () => {
		const parts = [part("a"), part("b"), part("c")];
		expect(pickOne(parts)).toBe(false);
		expect(tick(parts, ["c"], "a", true)).toEqual(["a", "c"]);
		expect(tick(parts, ["a", "c"], "a", false)).toEqual(["c"]);
	});

	test("a lone one is nothing to pick", () => {
		expect(pickOne([part("a")])).toBe(false);
	});
});

describe("settings files", () => {
	const parts = [part("a", { configs: 2, files: 2 }), part("b")];

	test("only the ones that are picked count", () => {
		expect(configCount(parts, ["a", "b"])).toBe(2);
		expect(configCount(parts, ["b"])).toBe(0);
	});

	test("a part of only settings files needs their tick", () => {
		expect(canInstall(parts, ["a"], false)).toBe(false);
		expect(canInstall(parts, ["a"], true)).toBe(true);
		expect(canInstall(parts, ["a", "b"], false)).toBe(true);
		expect(canInstall(parts, [], true)).toBe(false);
	});
});

describe("what is checked", () => {
	const titles = (parts: ModPart[], picked: string[]) =>
		questionChecks({ key: KEY, parts }, picked).map((check) => check.title);

	test("a HUD that makes room is named once", () => {
		const turnsOff = [{ files: 3, label: "toonhud", name: "toonhud" }];
		const parts = [part("a", { turnsOff }), part("b", { turnsOff })];
		expect(titles(parts, ["a", "b"])).toEqual([
			"Goes into TF2's custom folder",
			"toonhud is turned off",
		]);
	});

	test("TF2 uses the entry whose name comes first", () => {
		const text = (name: string) => {
			const conflicts = [{ files: 1, label: name, name }];
			const parts = [part("a", { conflicts })];
			return questionChecks({ key: KEY, parts }, ["a"])[1];
		};
		expect(text("Australium")?.title).toBe(
			"Australium has 1 of the same files"
		);
		expect(text("Australium")?.text).toStartWith("TF2 keeps using");
		expect(text("rockets")?.text).toBe("TF2 uses the ones of this mod.");
	});

	test("what isn't picked says nothing; two that share files do", () => {
		const parts = [
			part("a", { overlaps: ["b"] }),
			part("b", { overlaps: ["a"] }),
			part("c"),
		];
		expect(titles(parts, ["a", "c"])).toHaveLength(1);
		expect(titles(parts, ["a", "b"])).toContain("A and B share files");
	});
});
