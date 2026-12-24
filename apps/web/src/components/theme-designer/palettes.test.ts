/// <reference types="bun" />
import { expect, test } from "bun:test";
import { readablePalette } from "@hype/contracts/theme-readable";

import { READY_PALETTES } from "./palettes";

test("the ready colors need no correction", () => {
	for (const { day, name, night } of READY_PALETTES) {
		const fixes = [
			...readablePalette(day, "day").fixed,
			...readablePalette(night, "night").fixed,
		];
		expect({ fixes, name }).toEqual({ fixes: [], name });
	}
});

test("every set has a name of its own", () => {
	const names = READY_PALETTES.map(({ name }) => name);
	expect(new Set(names).size).toBe(names.length);
	expect(names.length).toBeGreaterThanOrEqual(16);
});
