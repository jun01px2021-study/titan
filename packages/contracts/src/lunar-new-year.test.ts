import { describe, expect, test } from "bun:test";

import {
	LUNAR_NEW_YEAR_YEARS,
	lunarNewYearFor,
	lunarNewYearNow,
	RED_PACKET_DESCRIPTION,
	RED_PACKET_PRIZES,
	RED_PACKET_WEIGHT_TOTAL,
	redPacketClaimSet,
	redPacketPrize,
} from "./lunar-new-year";

const at = (iso: string) => Date.parse(iso);

describe("Lunar New Year window", () => {
	test("2027 runs from 6 Feb 00:00 UTC to the Lantern Festival (20 Feb)", () => {
		expect(lunarNewYearNow(at("2027-02-05T23:59:59.999Z"))).toBeNull();
		expect(lunarNewYearNow(at("2027-02-06T00:00:00.000Z"))).toEqual({
			animal: "Goat",
			since: at("2027-02-06T00:00:00.000Z"),
			until: at("2027-02-21T00:00:00.000Z"),
			year: 2027,
		});
		expect(lunarNewYearNow(at("2027-02-20T23:59:59.999Z"))?.year).toBe(2027);
		expect(lunarNewYearNow(at("2027-02-21T00:00:00.000Z"))).toBeNull();
	});

	test("nothing before 2027", () => {
		expect(lunarNewYearNow(at("2026-12-22T12:00:00.000Z"))).toBeNull();
		expect(lunarNewYearFor(2026)).toBeNull();
	});

	test("the next Lunar New Year has a date", () => {
		const year = new Date().getUTCFullYear() + 1;
		expect(LUNAR_NEW_YEAR_YEARS).toContain(year);
	});

	test("one claim set per year", () => {
		expect(redPacketClaimSet(2027)).toBe("red-packet-2027");
	});
});

describe("red packet draw", () => {
	test("the weights are percentages", () => {
		expect(RED_PACKET_WEIGHT_TOTAL).toBe(100);
	});

	test("every roll maps to its prize, each prize to `weight` rolls", () => {
		const counts = new Map<number, number>();
		for (let roll = 0; roll < RED_PACKET_WEIGHT_TOTAL; roll += 1) {
			const cents = redPacketPrize(roll);
			counts.set(cents, (counts.get(cents) ?? 0) + 1);
		}
		for (const prize of RED_PACKET_PRIZES) {
			expect(counts.get(prize.cents)).toBe(prize.weight);
		}
	});

	test("rolls outside the table are refused", () => {
		expect(() => redPacketPrize(-1)).toThrow(RangeError);
		expect(() => redPacketPrize(RED_PACKET_WEIGHT_TOTAL)).toThrow(RangeError);
		expect(() => redPacketPrize(1.5)).toThrow(RangeError);
	});

	test("lucky amounts only, never a 4", () => {
		for (const prize of RED_PACKET_PRIZES) {
			expect(String(prize.cents)).not.toContain("4");
		}
	});

	test("the description states every prize and its odds", () => {
		expect(RED_PACKET_DESCRIPTION).toContain("$0.88 (30%)");
		expect(RED_PACKET_DESCRIPTION).toContain("$18.88 (2%)");
		expect(RED_PACKET_DESCRIPTION).toContain("5 hours");
	});
});
