/// <reference types="bun" />

import { describe, expect, test } from "bun:test";
import { codeAfterKey, tabStop } from "./safe-codes-keys";

const taken = new Set([2000, 2001, 2005, 2015, 2999]);
const from = (code: number, key: string) =>
	codeAfterKey({ columns: 10, first: 2000, from: code, key, taken });

describe("the code the Tab key stops at", () => {
	const stop = (at: number | null, chosen: number | null) =>
		tabStop({ at, chosen, first: 2000, taken });

	test("where the arrow keys were, else the wheels, else the first left", () => {
		expect(stop(2100, 2200)).toBe(2100);
		expect(stop(null, 2200)).toBe(2200);
		expect(stop(null, null)).toBe(2002);
	});

	test("never a used code or one of another first digit", () => {
		expect(stop(2005, 4821)).toBe(2002);
		expect(stop(1999, 3000)).toBe(2002);
	});

	test("none when every code is used", () => {
		const all = new Set(Array.from({ length: 1000 }, (_, i) => 2000 + i));
		expect(tabStop({ at: null, chosen: null, first: 2000, taken: all })).toBe(
			null
		);
	});
});

describe("the arrow keys between the codes", () => {
	test("skip used codes", () => {
		expect(from(2004, "ArrowRight")).toBe(2006);
		expect(from(2006, "ArrowLeft")).toBe(2004);
		expect(from(2025, "ArrowUp")).toBe(null);
		expect(from(2003, "ArrowDown")).toBe(2013);
	});

	test("Home and End go to the first and last code that is left", () => {
		expect(from(2500, "Home")).toBe(2002);
		expect(from(2500, "End")).toBe(2998);
	});

	test("stop at the edge and leave other keys alone", () => {
		expect(from(2002, "ArrowLeft")).toBe(null);
		expect(from(2995, "ArrowDown")).toBe(null);
		expect(from(2500, "Tab")).toBe(null);
	});
});
