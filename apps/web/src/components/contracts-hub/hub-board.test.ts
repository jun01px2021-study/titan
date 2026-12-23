import { describe, expect, test } from "bun:test";

import { DAY, HOUR } from "@hype/contracts/contract-time";
import { DEFAULT_VIEW } from "@hype/contracts/contracts-hub-view";

import {
	boardParts,
	eventProgress,
	heldContracts,
	limitWords,
} from "./hub-board";
import { scopeHub } from "./hub-tabs";
import { sampleHub } from "./sample-hub";
import type { HubContract } from "./types";

const NOW = Date.UTC(2026, 10, 30, 15, 0, 0);
const ids = (list: readonly HubContract[]) => list.map((c) => c.id);
const partsOf = (
	state: Parameters<typeof sampleHub>[1],
	tab: Parameters<typeof scopeHub>[1],
	view = DEFAULT_VIEW,
	now = NOW
) => boardParts(scopeHub(sampleHub(NOW, state), tab), view, now);

describe("heldContracts", () => {
	test("nothing taken, one running, one finished", () => {
		const held = (state: Parameters<typeof sampleHub>[1]) => {
			const { ready, running } = heldContracts(
				sampleHub(NOW, state).contracts,
				NOW
			);
			return [ids(ready), ids(running)];
		};
		expect(held("none")).toEqual([[], []]);
		expect(held("taken")).toEqual([[], ["job-cart"]]);
		expect(held("ready")).toEqual([["job-medic"], []]);
	});

	test("a contract of any board tab counts, a daily or a campaign does not", () => {
		const { ready, running } = heldContracts(
			sampleHub(NOW, "busy").contracts,
			NOW
		);
		expect(ids(ready)).toEqual(["job-medic"]);
		expect(ids(running)).toContain("side-point");
		expect(ids(running)).toContain("class-giant");
		for (const { kind } of running) {
			expect(["job", "side", "class"]).toContain(kind);
		}
	});
});

describe("boardParts", () => {
	test("the held contract is in no list under the tabs", () => {
		const { available, completed, stock } = partsOf("taken", "market");
		expect(ids(available)).toHaveLength(3);
		expect(ids(stock)).toHaveLength(3);
		expect([...ids(available), ...ids(completed)]).not.toContain("job-cart");
	});

	test("a locked Elite contract stays with the ones on offer", () => {
		const { available, completed } = partsOf("none", "elite");
		expect(ids(available)).toEqual(["class-giant", "class-decade"]);
		expect(completed).toEqual([]);
	});

	test("completed contracts come newest first, also with nothing on offer", () => {
		const { available, completed } = partsOf("sold-out", "market");
		expect(available).toEqual([]);
		expect(ids(completed)).toEqual([
			"done-supply",
			"done-lines",
			"done-bridge",
			"done-late",
		]);
	});

	test("a filter changes what is shown, not what the tab has", () => {
		const { available, stock } = partsOf("none", "market", {
			...DEFAULT_VIEW,
			q: "night shift",
		});
		expect(ids(available)).toEqual(["job-night"]);
		expect(stock).toHaveLength(4);
	});

	test("an offer that ran out while the page was open is gone", () => {
		const { available, completed } = partsOf(
			"none",
			"market",
			DEFAULT_VIEW,
			NOW + 15 * HOUR
		);
		expect(available).toEqual([]);
		expect(ids(completed)).not.toContain("job-night");
	});
});

describe("limitWords", () => {
	const [base] = sampleHub(NOW, "none").contracts;
	const limited = (...hours: (number | null)[]): HubContract[] =>
		hours.flatMap((h) =>
			base ? [{ ...base, timeLimitSeconds: h === null ? null : h * 3600 }] : []
		);

	test("one limit, a range, or none", () => {
		expect(limitWords(limited(12, 12))).toBe("12 hours");
		expect(limitWords(limited(72, null, 1))).toBe("1 hour to 3 days");
		expect(limitWords(limited(null))).toBeNull();
		expect(limitWords([])).toBeNull();
	});
});

describe("eventProgress", () => {
	const { contracts } = sampleHub(NOW, "none");

	test("counts the event that wants finished contracts", () => {
		expect(eventProgress(contracts, NOW)).toMatchObject({
			done: 2,
			goal: 5,
			reward: "Smissmas Turn-In",
		});
	});

	test("nothing once it is over, or without one", () => {
		expect(eventProgress(contracts, NOW + 10 * DAY)).toBeNull();
		expect(eventProgress(sampleHub(NOW, "busy").contracts, NOW)).toBeNull();
	});
});
