/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import {
	auctionPhase,
	HOUR_MS,
	MINUTE_MS,
	nextMinBid,
	payoutOf,
	viewerState,
} from "@hype/contracts/auction-rules";

import { formatCredits } from "@/lib/format";

import { bidCopy, FEE_PCT } from "./auction-copy";
import {
	browseAuctions,
	myAuctions,
	myBids,
	newest,
	outbidCount,
	resultText,
	rowNote,
	shownState,
} from "./auction-list";
import { sampleAuctions } from "./sample-auctions";
import type { Auction } from "./types";

const NOW = Date.parse("2026-11-30T12:00:00.000Z");
const all = sampleAuctions(NOW);
const byId = (id: string) => {
	const found = all.find((a) => a.id === id);
	if (!found) {
		throw new Error(`no sample auction ${id}`);
	}
	return found;
};
/** An auction of Titan itself; `startsIn` puts its start ahead. */
const houseOf = (id: string, startsIn = 0): Auction => ({
	...byId(id),
	buyout: null,
	id: `house-${id}`,
	seller: null,
	...(startsIn > 0
		? {
				bidCount: 0,
				currentBid: null,
				endsAt: new Date(NOW + startsIn + HOUR_MS).toISOString(),
				startedAt: new Date(NOW + startsIn).toISOString(),
				viewer: null,
			}
		: {}),
});
const ids = (list: { id: string }[]) => list.map((a) => a.id);
/** What the seller of a sample gets, as the texts write it. */
const paid = (id: string) =>
	formatCredits(payoutOf(byId(id).currentBid ?? 0), { unit: true });

describe("sample auctions follow the rules", () => {
	test("every bid beats the one before by the minimum step", () => {
		for (const auction of all) {
			const amounts = auction.bids.map((b) => b.amount).reverse();
			expect(amounts[0] ?? auction.startPrice).toBe(auction.startPrice);
			for (let i = 1; i < amounts.length; i += 1) {
				const before = amounts[i - 1] ?? 0;
				expect(amounts[i]).toBeGreaterThanOrEqual(
					nextMinBid({
						buyout: null,
						cap: null,
						currentBid: before,
						startPrice: auction.startPrice,
					})
				);
			}
			if (auction.buyout !== null) {
				expect(auction.currentBid ?? 0).toBeLessThan(auction.buyout);
			}
		}
	});

	test("nobody bids twice in a row, and the seller never bids", () => {
		for (const auction of all) {
			for (const [i, bid] of auction.bids.entries()) {
				expect(bid.bidder).not.toBe(auction.bids[i + 1]?.bidder);
				expect(bid.mine && auction.viewer?.isSeller).toBeFalsy();
			}
		}
	});

	test("the sample states are what their ids say", () => {
		for (const id of ["leading", "seller", "won", "lost", "sold", "unsold"]) {
			expect(viewerState(byId(id), NOW)).toBe(id as never);
		}
		expect(viewerState(byId("closing"), NOW)).toBe("outbid");
		expect(viewerState(byId("watching"), NOW)).toBe("watching");
	});
});

describe("browse", () => {
	test("running auctions only, the soonest end first", () => {
		const shown = browseAuctions(all, {}, NOW);
		expect(ids(shown).slice(0, 3)).toEqual(["closing", "closing-2", "leading"]);
		expect(ids(shown)).not.toContain("won");
		const ends = shown.map((a) => Date.parse(a.endsAt));
		expect(ends).toEqual([...ends].sort((a, b) => a - b));
	});

	test("filters", () => {
		expect(ids(browseAuctions(all, { filter: "ending" }, NOW))).toEqual([
			"closing",
			"closing-2",
			"leading",
			"buyout",
		]);
		for (const a of browseAuctions(all, { filter: "no-bids" }, NOW)) {
			expect(a.bidCount).toBe(0);
		}
		for (const a of browseAuctions(all, { filter: "buyout" }, NOW)) {
			expect(a.buyout).not.toBeNull();
		}
	});

	test("search and quality", () => {
		expect(ids(browseAuctions(all, { search: " lost wail" }, NOW))).toEqual([
			"closing",
		]);
		expect(
			ids(browseAuctions(all, { quality: "Legendary" }, NOW)).sort()
		).toEqual(["leading", "watching"]);
	});

	test("orders", () => {
		const low = browseAuctions(all, { sort: "price-low" }, NOW);
		expect(low[0]?.id).toBe("tag");
		const busy = browseAuctions(all, { sort: "bids" }, NOW);
		expect(busy[0]?.id).toBe("closing");
	});
});

describe("my bids and my auctions", () => {
	test("running first, then ended, newest end on top", () => {
		expect(ids(myBids(all, NOW))).toEqual([
			"closing",
			"leading",
			"bucket",
			"won",
			"lost",
		]);
		expect(ids(myAuctions(all, NOW))).toEqual([
			"seller",
			"seller-fresh",
			"sold",
			"unsold",
		]);
		expect(outbidCount(all, NOW)).toBe(2);
	});

	test("the note says where the credits are", () => {
		const note = (id: string) => rowNote(byId(id), viewerState(byId(id), NOW));
		expect(note("leading")).toContain("is held");
		expect(note("closing")).toContain("came back");
		expect(note("sold")).toContain(`You got ${paid("sold")}`);
		expect(note("sold").includes("fee")).toBe(FEE_PCT > 0);
		expect(note("unsold")).toContain("back in your inventory");
	});

	test("the result says where the item and the credits went", () => {
		const result = (id: string) =>
			resultText(byId(id), viewerState(byId(id), NOW));
		expect(result("won")).toContain("in your inventory");
		expect(result("lost")).toContain("came back");
		expect(result("sold")).toContain(`You got ${paid("sold")}`);
		expect(result("sold").includes("% fee")).toBe(FEE_PCT > 0);
		expect(result("unsold")).toContain("no fee");
	});
});

describe("after the last second, until the server has settled it", () => {
	// 40 minutes on, the samples below are past their end but still "active".
	const later = NOW + 40 * MINUTE_MS;

	test("nobody has won, lost or sold yet", () => {
		for (const id of ["leading", "closing", "closing-2"]) {
			const auction = byId(id);
			const state = shownState(auction, later);
			expect(state).toBe("over");
			expect(rowNote(auction, state)).toContain("result follows");
			expect(resultText(auction, state)).toContain("result follows");
			const copy = bidCopy(auction, state, auctionPhase(auction, later));
			expect(copy.label).toBe("Highest bid");
			expect(copy.note).not.toContain("won");
		}
	});

	test("a settled or running auction reads as its state says", () => {
		for (const id of ["leading", "seller", "won", "lost", "sold", "unsold"]) {
			expect(shownState(byId(id), NOW)).toBe(viewerState(byId(id), NOW));
		}
	});
});

describe("a cancelled auction", () => {
	const cancelled = (id: string): Auction => ({
		...byId(id),
		status: "cancelled",
	});
	const texts = (a: Auction) => {
		const state = shownState(a, NOW);
		expect(state).toBe("cancelled");
		return { result: resultText(a, state), row: rowNote(a, state) };
	};

	test("without bids the item is back with the seller", () => {
		const { result, row } = texts(cancelled("seller-fresh"));
		expect(row).toBe("Cancelled. The item is back in your inventory");
		expect(result).toContain("before anyone bid");
	});

	test("with bids the leading bid went back too, and nobody won", () => {
		const auction = cancelled("leading");
		const { result, row } = texts(auction);
		const mine = formatCredits(auction.viewer?.myBid ?? 0, { unit: true });
		expect(row).toBe(`Cancelled. Your bid of ${mine} came back`);
		expect(result).toContain("went back to its bidder");
		const copy = bidCopy(auction, "cancelled", auctionPhase(auction, NOW));
		expect(copy.label).toBe("Last bid");
		expect(copy.note).not.toContain("won");
	});
});

test("the newer answer of the server wins", () => {
	const old = { now: "2026-11-30T12:00:00.000Z" };
	const fresh = { now: "2026-11-30T12:00:05.000Z" };
	expect(newest(old, fresh)).toBe(fresh);
	expect(newest(fresh, old)).toBe(fresh);
});

describe("auctions of Titan", () => {
	const soon = houseOf("no-bids", 20 * MINUTE_MS);
	const later = houseOf("sandvich", 2 * HOUR_MS);

	test("the ones that have not started come last and never end soon", () => {
		const list = [later, soon, ...all];
		expect(shownState(soon, NOW)).toBe("upcoming");
		for (const sort of ["ending", "newest"] as const) {
			expect(ids(browseAuctions(list, { sort }, NOW)).slice(-2)).toEqual([
				soon.id,
				later.id,
			]);
		}
		expect(ids(browseAuctions(list, { filter: "ending" }, NOW))).not.toContain(
			soon.id
		);
	});

	test("one that staff put up is not among their own auctions", () => {
		const mine = houseOf("seller");
		expect(mine.viewer?.isSeller).toBe(true);
		expect(ids(myAuctions([mine, ...all], NOW))).not.toContain(mine.id);
	});

	test("the result names no seller and no payout", () => {
		const sold = resultText(houseOf("sold"), "sold");
		expect(sold).toContain("Titan keeps the credits");
		expect(sold).not.toContain("You got");
		expect(resultText(houseOf("unsold"), "unsold")).toBe(
			"This auction ended without bids."
		);
		const cancelled: Auction = { ...houseOf("no-bids"), status: "cancelled" };
		expect(resultText(cancelled, "cancelled")).toBe(
			"This auction was cancelled before anyone bid."
		);
		expect(
			resultText({ ...cancelled, currentBid: 500 }, "cancelled")
		).toContain("went back to its bidder");
		expect(resultText(houseOf("won"), "won")).toBe(
			resultText(byId("won"), "won")
		);
	});
});
