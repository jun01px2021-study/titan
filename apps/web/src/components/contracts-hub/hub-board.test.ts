import { describe, expect, test } from "bun:test";

import { HOUR } from "@hype/contracts/contract-time";
import { DEFAULT_VIEW } from "@hype/contracts/contracts-hub-view";

import {
	boardParts,
	claimCounts,
	finishedGuildRuns,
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

/** The sample with some of its contracts as guild contracts. */
const guildHub = (
	state: Parameters<typeof sampleHub>[1],
	...guild: string[]
) => {
	const hub = sampleHub(NOW, state);
	return {
		...hub,
		contracts: hub.contracts.map((c) =>
			guild.includes(c.id) ? { ...c, guildContractId: c.id } : c
		),
	};
};

describe("claimCounts", () => {
	test("only finished contracts count, each on its own tab", () => {
		const counts = (state: Parameters<typeof sampleHub>[1]) =>
			claimCounts(sampleHub(NOW, state), NOW);
		expect(counts("taken")).toEqual({
			elite: 0,
			guild: 0,
			market: 0,
			side: 0,
		});
		expect(counts("ready")).toEqual({
			elite: 0,
			guild: 0,
			market: 1,
			side: 0,
		});
	});

	test("a finished guild contract counts on the Guild tab only (#1655)", () => {
		expect(claimCounts(guildHub("ready", "job-medic"), NOW)).toEqual({
			elite: 0,
			guild: 1,
			market: 0,
			side: 0,
		});
	});
});

describe("finishedGuildRuns", () => {
	test("finished ones come newest first, held ones and offers never", () => {
		const hub = guildHub("taken", "job-cart", "done-lines", "done-supply");
		expect(ids(finishedGuildRuns(hub, NOW))).toEqual([
			"done-supply",
			"done-lines",
		]);
		expect(finishedGuildRuns(guildHub("none", "job-night"), NOW)).toEqual([]);
	});
});

describe("boardParts", () => {
	test("a contract the player holds is not in its tab (#1858)", () => {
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
		const view = { ...DEFAULT_VIEW, q: "night shift" };
		const { available, stock } = partsOf("none", "market", view);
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
