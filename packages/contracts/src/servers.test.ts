import { describe, expect, test } from "bun:test";

import {
	PING_URL_MAX_LENGTH,
	pingTarget,
	pingUrlSchema,
	playerAlertAboveSchema,
	playerAlertNumber,
} from "./servers";

describe("pingTarget", () => {
	test("accepts https titan.tf subdomains and drops the fragment", () => {
		expect(pingTarget("https://ping-sg1.titan.tf/")).toBe(
			"https://ping-sg1.titan.tf/"
		);
		expect(pingTarget("  https://ping-de1.titan.tf#x ")).toBe(
			"https://ping-de1.titan.tf/"
		);
		expect(pingTarget("https://a.b.titan.tf:8443/p")).toBe(
			"https://a.b.titan.tf:8443/p"
		);
	});

	test("refuses anything a page may not or should not call", () => {
		for (const bad of [
			"",
			null,
			undefined,
			"not a url",
			"http://ping-sg1.titan.tf/",
			"https://titan.tf/",
			"https://eviltitan.tf/",
			"https://ping.titan.tf.evil.com/",
			"https://user:pw@ping-sg1.titan.tf/",
			"https://sin-speed.hetzner.com/",
			"javascript:alert(1)",
			`https://ping.titan.tf/${"a".repeat(PING_URL_MAX_LENGTH)}`,
		]) {
			expect(pingTarget(bad)).toBeNull();
		}
	});
});

describe("pingUrlSchema", () => {
	test("keeps empty as no ping point and saves the normal form", () => {
		expect(pingUrlSchema.parse("")).toBe("");
		expect(pingUrlSchema.parse("   ")).toBe("");
		expect(pingUrlSchema.parse(" https://PING-SG1.titan.tf ")).toBe(
			"https://ping-sg1.titan.tf/"
		);
	});

	test("rejects addresses the browser would refuse", () => {
		expect(pingUrlSchema.safeParse("http://ping-sg1.titan.tf/").success).toBe(
			false
		);
		expect(pingUrlSchema.safeParse("https://example.com/").success).toBe(false);
	});
});

test("the player count alert takes 0 to 100, the same typed and sent (#409)", () => {
	for (const [typed, saved] of [
		["0", 0],
		[" 24 ", 24],
		["100", 100],
	] as const) {
		expect(playerAlertNumber(typed)).toBe(saved);
		expect(playerAlertAboveSchema.parse(saved)).toBe(saved);
	}
	for (const typed of ["", "  ", "101", "-1", "2.5", "1e1", "many"]) {
		expect(playerAlertNumber(typed)).toBeNull();
	}
	for (const sent of [101, -1, 2.5, "24", Number.NaN]) {
		expect(playerAlertAboveSchema.safeParse(sent).success).toBe(false);
	}
});
