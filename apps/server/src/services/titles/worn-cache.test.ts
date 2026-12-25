// The list of worn titles in memory (#1459): requests answer from it while it
// is reloaded behind them, and a change of one player shows at once.
import { describe, expect, test } from "bun:test";

import { createWornCache } from "./worn-cache";

const NOW = new Date("2026-07-20T12:00:00Z");
const later = (seconds: number): Date =>
	new Date(NOW.getTime() + seconds * 1000);

/** A cache over `stored`, whose reads wait while `hold()` is in force. */
function setup(stored: Record<string, string>) {
	const reads: (string[] | "all")[] = [];
	const failures: Error[] = [];
	let gate = Promise.resolve();
	const cache = createWornCache<string>(async (userIds) => {
		reads.push(userIds ?? "all");
		// As a query sees it: the rows of the moment it began.
		const rows = Object.entries(stored).filter(
			([userId]) => !userIds || userIds.includes(userId)
		);
		await gate;
		const failure = failures.pop();
		if (failure) {
			throw failure;
		}
		return new Map(rows);
	});
	const errors: unknown[] = [];
	return {
		cache,
		errors,
		/** The next read fails. */
		fail: (error: Error) => failures.push(error),
		hold: () => {
			const { promise, resolve } = Promise.withResolvers<void>();
			gate = promise;
			return () => {
				gate = Promise.resolve();
				resolve();
			};
		},
		keep: (now: Date) => cache.keep((error) => errors.push(error), now),
		reads,
		stored,
	};
}

/** Lets the reads under way finish. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("the worn titles in memory", () => {
	test("the first request waits, the next ones read nothing for 30 seconds", async () => {
		const { cache, keep, reads } = setup({ a: "Admin" });
		await Promise.all([keep(NOW), keep(NOW)]);
		expect(cache.get("a")).toBe("Admin");
		expect(cache.get("b")).toBeNull();
		await keep(later(29));
		expect(reads).toEqual(["all"]);
	});

	test("past 30 seconds a request does not wait for the reload", async () => {
		const { cache, hold, keep, reads, stored } = setup({ a: "Admin" });
		await keep(NOW);
		stored.a = "Hero";
		const release = hold();
		await Promise.all([keep(later(31)), keep(later(31))]);
		expect(cache.get("a")).toBe("Admin");
		expect(reads).toEqual(["all", "all"]);
		release();
		await settle();
		expect(cache.get("a")).toBe("Hero");
	});

	test("past 5 minutes, and for `load`, the reload comes first", async () => {
		const { cache, keep, stored } = setup({ a: "Admin" });
		await keep(NOW);
		stored.a = "Hero";
		await keep(later(301));
		expect(cache.get("a")).toBe("Hero");
		stored.a = "Mod";
		await cache.load(later(332));
		expect(cache.get("a")).toBe("Mod");
	});

	test("a changed player is read again before the next answer, and nobody else", async () => {
		const { cache, keep, reads, stored } = setup({ a: "Admin", b: "Mod" });
		await keep(NOW);
		stored.a = "Hero";
		stored.b = "Hero";
		cache.forget("a");
		expect(cache.get("a")).toBeNull();
		await keep(later(1));
		expect(cache.get("a")).toBe("Hero");
		expect(cache.get("b")).toBe("Mod");
		expect(reads).toEqual(["all", ["a"]]);
	});

	test("a reload that began before a change does not bring the old title back", async () => {
		const { cache, hold, keep, reads, stored } = setup({ a: "Admin" });
		await keep(NOW);
		const release = hold();
		await keep(later(31));
		stored.a = "Hero";
		cache.forget("a");
		release();
		await keep(later(32));
		await settle();
		expect(cache.get("a")).toBe("Hero");
		expect(reads).toEqual(["all", "all", ["a"]]);
	});

	test("a change without a known player reloads everyone first", async () => {
		const { cache, keep, stored } = setup({ a: "Admin", b: "Mod" });
		await keep(NOW);
		stored.a = "Hero";
		stored.b = "Hero";
		cache.forget(null);
		await keep(later(1));
		expect([cache.get("a"), cache.get("b")]).toEqual(["Hero", "Hero"]);
	});

	test("a reload that fails keeps the last titles and is tried again", async () => {
		const { cache, errors, fail, keep, stored } = setup({ a: "Admin" });
		await keep(NOW);
		stored.a = "Hero";
		fail(new Error("no database"));
		await keep(later(31));
		await settle();
		expect(errors).toHaveLength(1);
		expect(cache.get("a")).toBe("Admin");
		await keep(later(32));
		await settle();
		expect(cache.get("a")).toBe("Hero");
	});
});
