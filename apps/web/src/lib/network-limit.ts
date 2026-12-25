import { rateLimitSubjectIp } from "@hype/contracts/client-ip";

import { isKnownVisitor, SIGN_IN } from "./crawl-limit";

// How many pages the signed-out visitors of one network may open together
// (src/proxy.ts, #2032). A crawler with a current browser cannot be told apart
// by its name: on 24 and 25 December 2026 "Chrome 159" on Linux and "Chrome
// 158" on Windows opened up to 1,433 pages in a minute, each address only
// about ten. But 95% of those pages came from five networks (the first half of
// an IPv4 address), with hundreds of addresses each.
//
// So a network is only slowed down with many addresses at once and more pages
// than the budget. In 46 hours of real visits that was the crawler and nobody
// else: the busiest other network had 33 addresses and 38 pages in ten
// minutes. One address, a home or an office with many tabs, never counts as
// many. Somebody who is signed in is never limited, and /login always opens.

/** Pages one network may open per second, over time. */
export const NETWORK_PAGES_PER_SECOND = 1;
/** Pages it may open at once after a pause. */
export const NETWORK_BURST = 120;
/** Fewer addresses than this are never slowed down. */
export const NETWORK_ADDRESSES = 20;
/** The addresses count while they came by in this time. */
export const NETWORK_WINDOW_MS = 10 * 60_000;

/** Prefetches stop at half the budget, so the rest is for real clicks. */
const PREFETCH_FLOOR = NETWORK_BURST / 2;
/** Above this many networks, the ones that went quiet are forgotten. */
const MAX_NETWORKS = 5000;
const REPORT_EVERY_MS = 10 * 60_000;

/** "203.0" for an IPv4 address, "2001:db8" for IPv6; null without an address. */
export function networkOf(address: string | null | undefined): string | null {
	const subject = address ? rateLimitSubjectIp(address, 48) : "";
	const separator = subject.includes(":") ? ":" : ".";
	const [first, second] = subject.split(separator);
	return first && second ? `${first}${separator}${second}` : null;
}

export interface NetworkVisit {
	address: string | null;
	agent: string | null | undefined;
	pathname: string;
	/** Next's own head start for a link, not a click. */
	prefetch: boolean;
	signedIn: boolean;
}

interface Network {
	/** The last addresses, oldest first: address, time of its last visit. */
	addresses: Map<string, number>;
	at: number;
	tokens: number;
}

/** Remembers the address; true when enough others came by in the window. */
function hasManyAddresses(
	{ addresses }: Network,
	address: string,
	at: number
): boolean {
	addresses.delete(address);
	addresses.set(address, at);
	const [oldest] = addresses;
	if (oldest && addresses.size > NETWORK_ADDRESSES) {
		addresses.delete(oldest[0]);
	}
	const [first] = addresses.values();
	return (
		addresses.size >= NETWORK_ADDRESSES &&
		first !== undefined &&
		at - first <= NETWORK_WINDOW_MS
	);
}

/**
 * One limiter per web process. `refuses(visit)` is true when this page must
 * answer 429. The report has counts only, never an address.
 */
export function createNetworkLimit(
	report: (line: string) => void = () => undefined,
	now: () => number = Date.now
) {
	const networks = new Map<string, Network>();
	let refused = 0;
	let reportedAt = 0;
	const networkAt = (name: string, at: number): Network => {
		const known = networks.get(name);
		if (known) {
			return known;
		}
		if (networks.size >= MAX_NETWORKS) {
			for (const [key, { at: last }] of networks) {
				if (at - last > NETWORK_WINDOW_MS) {
					networks.delete(key);
				}
			}
		}
		const fresh: Network = { addresses: new Map(), at, tokens: NETWORK_BURST };
		if (networks.size < MAX_NETWORKS) {
			networks.set(name, fresh);
		}
		return fresh;
	};
	const countRefused = (at: number) => {
		refused += 1;
		if (at - reportedAt >= REPORT_EVERY_MS) {
			report(`[crawl] busy networks: ${refused} pages refused (429)`);
			reportedAt = at;
			refused = 0;
		}
	};
	return {
		refuses(visit: NetworkVisit): boolean {
			const { address, agent, pathname, prefetch, signedIn } = visit;
			const name = networkOf(address);
			if (
				signedIn ||
				!(address && name) ||
				SIGN_IN.test(pathname) ||
				isKnownVisitor(agent)
			) {
				return false;
			}
			const at = now();
			const network = networkAt(name, at);
			const earned = ((at - network.at) / 1000) * NETWORK_PAGES_PER_SECOND;
			network.tokens = Math.min(NETWORK_BURST, network.tokens + earned);
			network.at = at;
			const many = hasManyAddresses(network, address, at);
			if (many && network.tokens < (prefetch ? PREFETCH_FLOOR : 1)) {
				countRefused(at);
				return true;
			}
			network.tokens = Math.max(0, network.tokens - 1);
			return false;
		},
	};
}
