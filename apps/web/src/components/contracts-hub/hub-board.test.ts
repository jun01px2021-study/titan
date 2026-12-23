import { describe, expect, test } from "bun:test";

import { HOUR } from "@hype/contracts/contract-time";
import { DEFAULT_VIEW } from "@hype/contracts/contracts-hub-view";

import { boardParts, claimCounts, guildRuns, limitWords } from "./hub-board";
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

describe("guildRuns", () => {
	const hub = guildHub("taken", "job-cart", "done-lines", "done-supply");

	test("a held run is listed only while no picked card shows it", () => {
		expect(ids(guildRuns(hub, ["job-cart"], NOW).held)).toEqual([]);
		expect(ids(guildRuns(hub, [], NOW).held)).toEqual(["job-cart"]);
	});

	test("finished ones come newest first, offers never", () => {
		const { completed } = guildRuns(hub, ["done-supply"], NOW);
		expect(ids(completed)).toEqual(["done-supply", "done-lines"]);
		const offer = guildRuns(guildHub("none", "job-night"), [], NOW);
		expect(offer).toEqual({ completed: [], held: [] });
	});
});

describe("boardParts", () => {
	test("the contract the player holds is its own part, not on offer", () => {
		const { available, completed, held, stock } = partsOf("taken", "market");
		expect(ids(held)).toEqual(["job-cart"]);
		expect(ids(available)).toHaveLength(3);
		expect(ids(stock)).toHaveLength(3);
		expect([...ids(available), ...ids(completed)]).not.toContain("job-cart");
	});

	test("a held contract is on its own tab only", () => {
		expect(partsOf("none", "market").held).toEqual([]);
		expect(ids(partsOf("ready", "market").held)).toEqual(["job-medic"]);
		expect(partsOf("ready", "side").held).toEqual([]);
		for (const [tab, kind, id] of [
			["market", "job", "job-medic"],
			["side", "side", "side-point"],
			["elite", "class", "class-giant"],
		] as const) {
			const { held } = partsOf("busy", tab);
			expect(ids(held)).toContain(id);
			expect(new Set(held.map((c) => c.kind))).toEqual(new Set([kind]));
		}
	});

	test("a finished contract comes before a running one", () => {
		const hub = scopeHub(sampleHub(NOW, "ready"), "market");
		const [running] = partsOf("taken", "market").held;
		if (!running) {
			throw new Error("the sample has no running contract");
		}
		const both = { ...hub, contracts: [running, ...hub.contracts] };
		expect(ids(boardParts(both, DEFAULT_VIEW, NOW).held)).toEqual([
			"job-medic",
			"job-cart",
		]);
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
		expect(ids(partsOf("taken", "market", view).held)).toEqual(["job-cart"]);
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
