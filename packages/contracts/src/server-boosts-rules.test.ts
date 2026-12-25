// The two clocks of a server boost (titantf/titan#429).
import { describe, expect, test } from "bun:test";

import { serverBoostSlotSchema, setServerBoostSchema } from "./server-boosts";
import { boostFreeAt, boostXpEndsAt } from "./server-boosts-rules";

const HOUR = 3_600_000;
const NOW = new Date("2027-01-10T12:00:00.000Z");
const ago = (hours: number) => new Date(NOW.getTime() - hours * HOUR);

describe("boostXpEndsAt", () => {
	test("48 hours from the newest boost; more boosts do not add up", () => {
		expect(boostXpEndsAt([ago(40)], NOW)).toEqual(
			new Date(NOW.getTime() + 8 * HOUR)
		);
		expect(boostXpEndsAt([ago(40), ago(1), ago(30)], NOW)).toEqual(
			new Date(NOW.getTime() + 47 * HOUR)
		);
	});

	test("none without a boost, after 48 hours or before it was placed", () => {
		expect(boostXpEndsAt([], NOW)).toBeNull();
		expect(boostXpEndsAt([ago(48), ago(500)], NOW)).toBeNull();
		expect(boostXpEndsAt([ago(-1)], NOW)).toBeNull();
	});
});

test("a boost can be placed again 7 days after it was placed", () => {
	expect(boostFreeAt(NOW).toISOString()).toBe("2027-01-17T12:00:00.000Z");
});

test("a member has slots 1 and 2, and a server or none", () => {
	expect(serverBoostSlotSchema.parse({ slot: "2" })).toEqual({ slot: 2 });
	for (const slot of ["0", "3", "1.5", "x"]) {
		expect(serverBoostSlotSchema.safeParse({ slot }).success).toBe(false);
	}
	expect(setServerBoostSchema.safeParse({ serverId: null }).success).toBe(true);
	expect(setServerBoostSchema.safeParse({}).success).toBe(false);
	expect(setServerBoostSchema.safeParse({ serverId: "x" }).success).toBe(false);
});
