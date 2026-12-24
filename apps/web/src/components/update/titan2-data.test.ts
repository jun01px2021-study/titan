import { describe, expect, test } from "bun:test";

import { secondsToLaunch } from "./launch-countdown";
import { CHANGES, CHAPTERS, PROMISES, statusNow } from "./titan2-data";

const OFF = { auctions: false };
const ON = { auctions: true };

describe("statuses on the TITAN 2.0 page", () => {
	test("the auction house follows its flag", () => {
		const chapter = CHAPTERS.find((c) => c.id === "auction");
		const promise = PROMISES.find((p) => p.id === "auction");
		for (const part of [chapter, promise]) {
			if (!part) {
				throw new Error("the auction house is not on the page");
			}
			expect(statusNow(part, OFF)).toBe("later");
			expect(statusNow(part, ON)).toBe("live");
		}
	});

	test("a part without a flag keeps its own status", () => {
		expect(statusNow({ status: "partly" }, ON)).toBe("partly");
	});

	test("a promise and its chapter say the same", () => {
		for (const p of PROMISES) {
			const chapter = CHAPTERS.find((c) => c.id === p.chapter);
			expect([p.id, chapter?.status, chapter?.flag]).toEqual([
				p.id,
				p.status,
				p.flag,
			]);
		}
	});

	test("the full list has every line once", () => {
		const lines = CHANGES.flatMap((g) => g.items.map(([line]) => line));
		expect(new Set(lines).size).toBe(lines.length);
	});
});

describe("the launch", () => {
	test("a minute before, at, and after 1 January 2027, 00:00 UTC", () => {
		expect(secondsToLaunch(Date.UTC(2026, 11, 31, 23, 59))).toBe(60);
		expect(secondsToLaunch(Date.UTC(2027, 0, 1))).toBe(0);
		expect(secondsToLaunch(Date.UTC(2027, 0, 1, 0, 1))).toBe(-60);
	});
});
