/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { shownMode } from "@/hooks/use-mode";

describe("the mode under a site theme (#1784)", () => {
	test("a dark look with its own colours is only dark there", () => {
		for (const mode of ["classic", "lightsout", "navy"] as const) {
			expect(shownMode(mode, "mann-co")).toBe("dark");
			expect(shownMode(mode, null)).toBe(mode);
		}
	});

	test("light, dark and system stay what they are", () => {
		for (const mode of ["light", "dark", "system"] as const) {
			expect(shownMode(mode, "mann-co")).toBe(mode);
		}
	});
});
