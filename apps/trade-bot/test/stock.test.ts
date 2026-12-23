// The stock report: the full list of what the bot can send, and never an empty
// list because Steam did not answer.
import { afterEach, describe, expect, jest, test } from "bun:test";

import { BackendError } from "../src/backend";
import type { PayoutItem } from "../src/payout-backend";
import {
	MAX_STOCK_ITEMS,
	STOCK_INTERVAL_MS,
	StockReporter,
} from "../src/stock";
import type { OfferItem } from "../src/validator";
import { captureLogger, key, metal } from "./fixtures";

function setup(items: OfferItem[] = [key(), metal()], enabled = true) {
	const reports: PayoutItem[][] = [];
	const state = {
		items,
		reads: 0,
		reportError: null as Error | null,
		steamError: null as Error | null,
		/** Set: a read waits for it. */
		wait: null as Promise<void> | null,
	};
	const { logger } = captureLogger();
	const stock = new StockReporter({
		backend: {
			reportStock: (list) => {
				reports.push(list);
				return state.reportError
					? Promise.reject(state.reportError)
					: Promise.resolve();
			},
		},
		enabled,
		logger,
		steam: {
			freeItems: async () => {
				state.reads += 1;
				const now = state.items;
				await state.wait;
				if (state.steamError) {
					throw state.steamError;
				}
				return now;
			},
		},
	});
	return { reports, state, stock };
}

/** Let everything that is ready run. */
const flush = async () => {
	for (let i = 0; i < 20; i += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: one microtask after the other
		await Promise.resolve();
	}
};

afterEach(() => {
	jest.useRealTimers();
});

describe("a report", () => {
	test("lists every item with its Steam name, metal and keys too", async () => {
		const items = [key(), metal(), key({ market_hash_name: "Team Captain" })];
		const { reports, stock } = setup(items);
		await stock.report();
		expect(reports).toEqual([
			items.map((i) => ({
				assetId: i.assetid,
				name: i.market_hash_name as string,
			})),
		]);
	});

	test("Steam does not answer: nothing is sent, not an empty list", async () => {
		const { reports, state, stock } = setup();
		state.steamError = new Error("getInventoryContents timed out");
		await stock.report();
		expect(reports).toEqual([]);
		state.steamError = null;
		await stock.report();
		expect(reports).toHaveLength(1);
	});

	test("Steam sends no names at all: nothing is sent", async () => {
		const { market_hash_name: _, ...unnamed } = key();
		const { reports, state, stock } = setup([unnamed]);
		await stock.report();
		expect(reports).toEqual([]);
		state.items = [unnamed, metal()];
		await stock.report();
		expect(reports[0]).toHaveLength(1);
	});

	test("a backpack that is really empty is reported as empty", async () => {
		const { reports, stock } = setup([]);
		await stock.report();
		expect(reports).toEqual([[]]);
	});

	test("holds at most 5000 items", async () => {
		const { reports, stock } = setup(
			Array.from({ length: MAX_STOCK_ITEMS + 3 }, () => metal())
		);
		await stock.report();
		expect(MAX_STOCK_ITEMS).toBe(5000);
		expect(reports[0]).toHaveLength(5000);
	});

	test("a server without the route, or one that is down, stops nothing", async () => {
		const { reports, state, stock } = setup();
		for (const error of [
			new BackendError(404, "NOT_FOUND", "no"),
			new BackendError(503, "UNAVAILABLE", "down"),
		]) {
			state.reportError = error;
			// biome-ignore lint/performance/noAwaitInLoops: one case after the other
			await stock.report();
		}
		state.reportError = null;
		await stock.report();
		expect(reports).toHaveLength(3);
	});
});

describe("when", () => {
	test("often enough for the server's 2 minutes", () => {
		expect(STOCK_INTERVAL_MS).toBeLessThanOrEqual(2 * 60_000);
	});

	test("several offer changes at once make one report", async () => {
		jest.useFakeTimers();
		const { reports, stock } = setup();
		stock.changed();
		stock.changed();
		stock.changed();
		expect(reports).toHaveLength(0);
		jest.advanceTimersByTime(5000);
		await flush();
		expect(reports).toHaveLength(1);
		stock.changed();
		jest.advanceTimersByTime(5000);
		await flush();
		expect(reports).toHaveLength(2);
	});

	test("a change during a report is reported after it, one read at a time", async () => {
		jest.useFakeTimers();
		const { reports, state, stock } = setup();
		const { promise, resolve } = Promise.withResolvers<void>();
		state.wait = promise;
		stock.report();
		stock.report();
		state.items = [metal()];
		stock.changed();
		jest.advanceTimersByTime(5000);
		await flush();
		expect(state.reads).toBe(1);
		state.wait = null;
		resolve();
		await flush();
		expect(state.reads).toBe(2);
		expect(reports.map((r) => r.length)).toEqual([2, 1]);
	});

	test("sending is switched off: Steam is not asked, nothing is reported", async () => {
		jest.useFakeTimers();
		const { reports, state, stock } = setup(undefined, false);
		stock.changed();
		jest.advanceTimersByTime(60_000);
		await stock.report();
		await flush();
		expect(state.reads).toBe(0);
		expect(reports).toEqual([]);
	});

	test("a stopped bot reports nothing, also not what it was reading", async () => {
		jest.useFakeTimers();
		const { reports, state, stock } = setup();
		const { promise, resolve } = Promise.withResolvers<void>();
		state.wait = promise;
		const running = stock.report();
		stock.changed();
		stock.stop();
		resolve();
		await running;
		jest.advanceTimersByTime(60_000);
		await stock.report();
		stock.changed();
		await flush();
		expect(state.reads).toBe(1);
		expect(reports).toEqual([]);
	});
});
