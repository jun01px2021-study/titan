/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import {
	formatTenure,
	milestoneLabel,
	plusLoyalty,
} from "./plus-loyalty-model";

describe("plus loyalty", () => {
	test("progress to the next tier", () => {
		const p = plusLoyalty(14);
		expect(p.tier?.id).toBe("gold");
		expect(p.next?.id).toBe("platinum");
		expect(p.monthsToNext).toBe(10);
		expect(p.stepProgress).toBeCloseTo(2 / 12);

		const fresh = plusLoyalty(0);
		expect(fresh.tier).toBeNull();
		expect(fresh.next?.id).toBe("steel");
		expect(fresh.monthsToNext).toBe(1);
		expect(fresh.stepProgress).toBe(0);

		const top = plusLoyalty(72);
		expect(top.next).toBeNull();
		expect(top.monthsToNext).toBe(0);
		expect(top.stepProgress).toBe(1);
	});

	test("tenure and tick labels read naturally", () => {
		expect(formatTenure(0)).toBe("0 months");
		expect(formatTenure(1)).toBe("1 month");
		expect(formatTenure(12)).toBe("1 year");
		expect(formatTenure(27)).toBe("2 years 3 months");
		expect(milestoneLabel(6)).toBe("6 mo");
		expect(milestoneLabel(24)).toBe("2 yr");
	});
});
