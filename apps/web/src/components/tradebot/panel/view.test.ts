/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import type { KeyOrder, TradebotConfig } from "../types";
import { keysFor } from "../types";
import {
	closedNotice,
	declineTitle,
	donationItems,
	GIFT_WAIT_MS,
	giftNotice,
	giftPollInterval,
	isOpen,
	isSlow,
	itemArt,
	itemsFor,
	itemsLabel,
	maxAmount,
	orderGets,
	orderGives,
	orderPollInterval,
	orderText,
	planSavings,
	quote,
	steamItemsLabel,
	stepsDone,
	wantOf,
} from "./view";

const config: TradebotConfig = {
	botOnline: true,
	botSendsOffers: false,
	botSteamId: "76561198000000001",
	enabled: true,
	exchange: {
		creditPackages: [
			{ creditsCents: 81_000, refined: 3 },
			{ creditsCents: 216_000, refined: 8 },
		],
		gemsPerKey: 45_000,
		gemsPerRefined: 900,
		maxKeys: 4,
		maxRefined: 200,
	},
	keysPerMonth: 1,
	keysPerYear: 10,
	maxMonths: 36,
	mode: "bot",
	orderTtlMinutes: 30,
	plans: [
		{ keys: 1, months: 1 },
		{ keys: 10, months: 12 },
	],
	tradeUrl: "https://steamcommunity.com/tradeoffer/new/?partner=1&token=x",
};

const order = (o: Partial<KeyOrder> = {}): KeyOrder => ({
	acceptedAt: null,
	bonusMonth: false,
	botOffer: null,
	botSteamId: config.botSteamId,
	code: "TITAN-K7Q2-M9XA",
	createdAt: new Date().toISOString(),
	expiresAt: new Date().toISOString(),
	failureReason: null,
	fulfilledAt: null,
	give: "refined",
	id: "o1",
	itemCount: 5,
	lastDecline: null,
	months: 0,
	payout: 4500,
	plusUntil: null,
	product: "gems",
	refundedAt: null,
	status: "pending",
	stuck: false,
	tradeOfferId: null,
	tradeUrl: config.tradeUrl,
	...o,
});

describe("a new trade", () => {
	test("both sides and the request follow the bot's rates", () => {
		expect(quote(config, { amount: 5, give: "refined", want: "gems" })).toEqual(
			{
				count: 5,
				give: "5 Refined Metal",
				months: 0,
				payout: 4500,
				request: { amount: 5, give: "refined", want: "gems" },
			}
		);
		expect(
			quote(config, { amount: 2, give: "keys", want: "gems" })?.payout
		).toBe(90_000);
		expect(quote(config, { amount: 12, give: "keys", want: "plus" })).toEqual({
			count: 10,
			give: "10 keys",
			months: 12,
			payout: 0,
			request: { months: 12 },
		});
	});

	test("credits come in the packages of the exchange only", () => {
		const credits = (amount: number) =>
			quote(config, { amount, give: "refined", want: "credits" });
		expect(credits(3)?.payout).toBe(81_000);
		expect(credits(3)?.request).toEqual({
			amount: 3,
			give: "refined",
			want: "credits",
		});
		expect(credits(4)).toBeNull();
	});

	test("nothing is offered for a wrong amount or a wrong item", () => {
		for (const amount of [0, -1, 1.5, Number.NaN, 201]) {
			expect(
				quote(config, { amount, give: "refined", want: "gems" })
			).toBeNull();
		}
		expect(quote(config, { amount: 5, give: "keys", want: "gems" })).toBeNull();
		expect(
			quote(config, { amount: 37, give: "keys", want: "plus" })
		).toBeNull();
		expect(
			quote(config, { amount: 3, give: "keys", want: "credits" })
		).toBeNull();
	});

	test("keys are not offered for gems while they have no price", () => {
		const none = { ...config, exchange: { ...config.exchange, maxKeys: 0 } };
		expect(itemsFor(config, "gems")).toEqual(["keys", "refined"]);
		expect(itemsFor(none, "gems")).toEqual(["refined"]);
		expect(itemsFor(config, "plus")).toEqual(["keys"]);
		expect(itemsFor(config, "credits")).toEqual(["refined"]);
		expect(maxAmount(config, { amount: 1, give: "keys", want: "gems" })).toBe(
			4
		);
	});

	test("months never cost more than a longer plan, and plans show their saving", () => {
		for (let m = 1; m < 36; m += 1) {
			expect(keysFor(config, m + 1)).toBeGreaterThanOrEqual(keysFor(config, m));
		}
		expect(keysFor(config, 24)).toBe(20);
		expect(planSavings(config, { keys: 10, months: 12 })).toBe(2);
		expect(planSavings(config, { keys: 1, months: 1 })).toBe(0);
	});

	test("a link may open the tab on one product", () => {
		expect(wantOf("plus")).toBe("plus");
		expect(wantOf("credits")).toBe("credits");
		expect(wantOf("nonsense")).toBe("gems");
		expect(wantOf(null)).toBe("gems");
	});
});

describe("wording", () => {
	test("item counts are exact, never shortened", () => {
		expect(itemsLabel("keys", 1)).toBe("1 key");
		expect(itemsLabel("refined", 1200)).toBe("1,200 Refined Metal");
		expect(steamItemsLabel("keys", 2)).toBe("2 x Mann Co. Supply Crate Key");
		expect(
			donationItems([
				{ count: 2, name: "Refined Metal" },
				{ count: 1, name: "Mann Co. Supply Crate Key" },
			])
		).toBe("2 x Refined Metal, 1 x Mann Co. Supply Crate Key");
	});

	test("a gift is followed from the click until the bot has answered", () => {
		const offer = (state: "accepting" | "received" | "refused", id = "2") => ({
			at: "2026-12-23T00:00:00.000Z",
			id,
			message: state === "refused" ? "One item is not tradable." : null,
			state,
		});
		const sent = { at: 1000, before: "1" };
		// Nothing sent, nothing said.
		expect(giftNotice(null, null, 1000)).toBeNull();
		expect(giftNotice(offer("received"), null, 1000)).toBeNull();
		expect(giftPollInterval(offer("received"), null, 1000)).toBe(false);
		// The offer from before the click is not the new one.
		const old = offer("refused", "1");
		expect(giftNotice(old, sent, 2000)?.title).toBe("Waiting for your offer");
		expect(giftPollInterval(old, sent, 2000)).toBe(5000);
		expect(giftPollInterval(old, sent, 1000 + GIFT_WAIT_MS)).toBe(false);
		// On its way, kept, not taken.
		expect(giftPollInterval(offer("accepting"), null, 2000)).toBe(5000);
		expect(giftNotice(offer("received"), sent, 2000)?.title).toBe(
			"Gift received. Thank you!"
		);
		expect(giftPollInterval(offer("received"), sent, 2000)).toBe(false);
		expect(giftNotice(offer("refused"), sent, 2000)).toMatchObject({
			failed: true,
			message: "One item is not tradable.",
		});
	});

	test("the heap grows with the amount", () => {
		expect(itemArt("refined", 1)).toContain("refined-pile-1");
		expect(itemArt("refined", 200)).toContain("refined-pile-5");
		expect(itemArt("keys", 1)).toContain("crate-key");
		expect(itemArt("keys", 10)).toContain("key-pile-10");
	});
});

describe("a live order", () => {
	test("says what was given and what arrives", () => {
		expect(orderGives(order())).toBe("5 Refined Metal");
		expect(orderGets(order())).toBe("4,500 gems");
		expect(orderGets(order({ months: 3, payout: 0, product: "plus" }))).toBe(
			"3 months of Titan+"
		);
	});

	test("goes through waiting, checking, done", () => {
		expect(stepsDone(order())).toBe(0);
		expect(stepsDone(order({ status: "accepted" }))).toBe(1);
		expect(stepsDone(order({ status: "held" }))).toBe(1);
		expect(stepsDone(order({ status: "fulfilled" }))).toBe(3);
		expect(isOpen(order({ status: "held" }))).toBe(true);
		expect(isOpen(order({ status: "expired" }))).toBe(false);
	});

	test("each state has its own words; a reversed trade is never called done", () => {
		const now = Date.now();
		const title = (o: Partial<KeyOrder>) => orderText(order(o), now).title;
		expect(title({})).toBe("Send 5 Refined Metal");
		expect(title({ status: "held" })).toContain("on hold");
		expect(title({ status: "accepted" })).toBe("Checking the trade");
		expect(title({ status: "accepted", stuck: true })).toContain("longer");
		expect(title({ status: "fulfilled" })).toBe("Gems added");
		expect(
			title({ refundedAt: new Date().toISOString(), status: "fulfilled" })
		).toBe("Trade taken back");
	});

	test("closed orders explain what happened", () => {
		expect(closedNotice(order({ status: "cancelled" }))?.message).toContain(
			"Nothing was taken"
		);
		expect(closedNotice(order({ status: "expired" }))?.title).toContain(
			"expired"
		);
		expect(closedNotice(order({ status: "fulfilled" }))).toBeNull();
		const decline = { at: null, code: "X", message: "" };
		expect(declineTitle({ ...decline, kind: "released" })).toContain(
			"did not complete"
		);
		expect(declineTitle({ ...decline, kind: "declined" })).toContain(
			"declined"
		);
	});

	test("long checks say so and poll slower", () => {
		const now = Date.now();
		const since = (ms: number) =>
			order({
				acceptedAt: new Date(now - ms).toISOString(),
				status: "accepted",
			});
		const fresh = since(30_000);
		const old = since(11 * 60_000);
		expect(isSlow(fresh, now)).toBe(false);
		expect(isSlow(old, now)).toBe(true);
		expect(orderPollInterval(fresh, now)).toBe(4000);
		expect(orderPollInterval(old, now)).toBe(30_000);
		expect(orderPollInterval(order({ status: "held" }), now)).toBe(30_000);
		expect(orderPollInterval(order({ status: "fulfilled" }), now)).toBe(false);
		expect(orderPollInterval(null, now)).toBe(false);
	});
});
