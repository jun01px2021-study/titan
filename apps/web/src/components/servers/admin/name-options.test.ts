/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { NAMES_SHOWN, nameOptions } from "./name-options";

const MAPS = ["koth_harvest_final", "koth_harvest_event", "pl_upward"];

describe("nameOptions", () => {
	test("shows every name before anything is typed", () => {
		expect(nameOptions(MAPS, "  ")).toEqual({
			free: null,
			more: 0,
			names: MAPS,
		});
	});

	test("finds names that hold every typed word, in any case", () => {
		expect(nameOptions(MAPS, "Event harvest").names).toEqual([
			"koth_harvest_event",
		]);
	});

	test("offers the typed text when no name is exactly that", () => {
		expect(nameOptions(MAPS, " koth_new ")).toEqual({
			free: "koth_new",
			more: 0,
			names: [],
		});
		expect(nameOptions(MAPS, "harvest").free).toBe("harvest");
	});

	test("puts the exact name first and does not offer it twice", () => {
		expect(nameOptions(["Fun stuff", "Fun"], "Fun")).toEqual({
			free: null,
			more: 0,
			names: ["Fun", "Fun stuff"],
		});
	});

	test("draws a part of a long list and counts the rest", () => {
		const long = Array.from({ length: NAMES_SHOWN + 7 }, (_, n) => `map_${n}`);
		const { more, names } = nameOptions(long, "map");
		expect(names).toHaveLength(NAMES_SHOWN);
		expect(more).toBe(7);
	});
});
