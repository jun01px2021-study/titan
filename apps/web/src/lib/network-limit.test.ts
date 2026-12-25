import { describe, expect, test } from "bun:test";

import {
	createNetworkLimit,
	NETWORK_ADDRESSES,
	NETWORK_BURST,
	NETWORK_PAGES_PER_SECOND,
	NETWORK_WINDOW_MS,
	type NetworkVisit,
	networkOf,
} from "./network-limit";

const CHROME =
	"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36";
const visit = (i: number, more: Partial<NetworkVisit> = {}): NetworkVisit => ({
	address: `198.51.${i % 250}.7`,
	agent: CHROME,
	pathname: "/u/1",
	prefetch: false,
	signedIn: false,
	...more,
});

describe("the network of an address", () => {
	test("is the first half of IPv4 and the first two groups of IPv6", () => {
		expect(networkOf("198.51.100.7")).toBe("198.51");
		expect(networkOf("::ffff:198.51.100.7")).toBe("198.51");
		expect(networkOf("2001:db8:1:2::7")).toBe("2001:db8");
		expect(networkOf("")).toBeNull();
		expect(networkOf(null)).toBeNull();
	});
});

describe("network limit", () => {
	test("many addresses together get the budget, then one page a second", () => {
		let at = 1_000_000;
		const lines: string[] = [];
		const limit = createNetworkLimit(
			(line) => lines.push(line),
			() => at
		);
		const passed = (pages: number) =>
			Array.from({ length: pages }, (_, i) => limit.refuses(visit(i))).filter(
				(refused) => !refused
			).length;
		expect(passed(1000)).toBe(NETWORK_BURST);
		at += 5000;
		expect(passed(1000)).toBe(5 * NETWORK_PAGES_PER_SECOND);
		expect(lines).toEqual(["[crawl] busy networks: 1 pages refused (429)"]);
		// Another network has its own budget.
		expect(limit.refuses(visit(1, { address: "203.0.113.9" }))).toBe(false);
	});

	test("prefetches stop first and leave the clicks their pages", () => {
		const limit = createNetworkLimit(undefined, () => 0);
		let prefetches = 0;
		for (let i = 0; i < 1000; i += 1) {
			prefetches += limit.refuses(visit(i, { prefetch: true })) ? 0 : 1;
		}
		expect(prefetches).toBe(NETWORK_BURST / 2 + 1);
		expect(limit.refuses(visit(1))).toBe(false);
	});

	test("few addresses are never slowed down, however many pages", () => {
		const limit = createNetworkLimit(undefined, () => 0);
		for (let i = 0; i < 2000; i += 1) {
			expect(limit.refuses(visit(i % (NETWORK_ADDRESSES - 1)))).toBe(false);
		}
	});

	test("addresses from before the window do not count", () => {
		let at = 0;
		const limit = createNetworkLimit(undefined, () => at);
		for (let i = 0; i < NETWORK_ADDRESSES; i += 1) {
			limit.refuses(visit(i));
		}
		at += NETWORK_WINDOW_MS + 1;
		for (let i = 0; i < 1000; i += 1) {
			expect(limit.refuses(visit(1))).toBe(false);
		}
	});

	test("signed in, sign-in pages, the game and link previews always pass", () => {
		const limit = createNetworkLimit(undefined, () => 0);
		for (let i = 0; i < 500; i += 1) {
			limit.refuses(visit(i));
		}
		expect(limit.refuses(visit(1))).toBe(true);
		const always: Partial<NetworkVisit>[] = [
			{ signedIn: true },
			{ pathname: "/login" },
			{ pathname: "/connect/launcher" },
			{ address: null },
			{ agent: "Mozilla/5.0 (Windows; Valve Source Client/0; ) Chrome/126.0" },
			{ agent: "Mozilla/5.0 (Windows; Valve Steam GameOverlay/1; )" },
			{ agent: "Mozilla/5.0 (compatible; Discordbot/2.0)" },
			// Named crawlers have their own pace (crawl-limit.ts).
			{ agent: "Mozilla/5.0 (compatible; bingbot/2.0)" },
		];
		for (const more of always) {
			expect(limit.refuses(visit(1, more))).toBe(false);
		}
	});

	test("made-up networks do not grow the list without end or get blocked", () => {
		const limit = createNetworkLimit(undefined, () => 0);
		for (let i = 0; i < 6000; i += 1) {
			const address = `2001:${i.toString(16)}::1`;
			expect(limit.refuses(visit(1, { address }))).toBe(false);
		}
	});
});
