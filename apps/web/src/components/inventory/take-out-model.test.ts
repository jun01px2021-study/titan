/// <reference types="bun" />

import { describe, expect, test } from "bun:test";
import type {
	CollectionItem,
	CollectionSection,
} from "@hype/contracts/inventory";

import { readyOf } from "./auto-slot-model";
import { canTakeOut, keptGroups } from "./take-out-model";

const item = (
	name: string,
	over: Partial<CollectionItem> = {}
): CollectionItem => ({
	available: false,
	image: "",
	itemId: name,
	name,
	owned: true,
	quality: "Rare",
	slotId: `slot-${name}`,
	...over,
});

const section = (
	key: string,
	items: CollectionItem[],
	over: Partial<CollectionSection> = {}
): CollectionSection => ({
	count: items.filter(({ owned }) => owned).length,
	items,
	key,
	title: key.toUpperCase(),
	total: items.length,
	...over,
});

const names = (sections: CollectionSection[], search = "") =>
	keptGroups(sections, search).map(({ items, title }) => [
		title,
		...items.map(({ name }) => name),
	]);

describe("what can come out of the book (#1821)", () => {
	const hat = item("Party Hat");
	const trail = item("Neon Trail");
	const old = item("Old Entry", { slotId: undefined });
	const missing = item("Missing", { owned: false, slotId: undefined });

	test("only items with a copy, each under its first section", () => {
		const sections = [
			section("hats", [hat, old, missing]),
			section("event", [hat, trail]),
			section("empty", [old]),
		];
		expect(names(sections)).toEqual([
			["HATS", "Party Hat"],
			["EVENT", "Neon Trail"],
		]);
		expect(names(sections, "neon")).toEqual([["EVENT", "Neon Trail"]]);
	});

	test("a book of old entries offers nothing", () => {
		expect(canTakeOut([section("hats", [old, missing])])).toBe(false);
		expect(canTakeOut([section("hats", [old, hat])])).toBe(true);
	});

	test("an optional section has nothing ready for an Auto slot", () => {
		const ready = item("Ready", { available: true, owned: false });
		expect(readyOf(section("hats", [ready, hat]))).toEqual([ready]);
		expect(readyOf(section("hats", [ready], { optional: true }))).toEqual([]);
	});
});
