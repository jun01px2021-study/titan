/// <reference types="bun" />

import { describe, expect, test } from "bun:test";
import type { BotOrderOffer } from "@hype/contracts/bot-exchange";

import type { KeyOrder, TradebotConfig } from "../types";
import {
	backpackNotice,
	extraNotice,
	LET_BOT_SEND,
	linkInDoubt,
	NO_OFFER_TEXT,
	offerView,
	orderSteps,
	sendsFor,
	whyNoOffer,
} from "./bot-offer-view";
import { ORDER_STEPS } from "./view";

const order = (
	offer: Partial<BotOrderOffer> | null,
	o: Partial<KeyOrder> = {}
): KeyOrder => ({
	acceptedAt: null,
	bonusMonth: false,
	botOffer: offer && {
		message: null,
		reason: null,
		sentAt: null,
		state: "wanted",
		tradeOfferId: null,
		...offer,
	},
	botSteamId: "76561198000000001",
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
	tradeUrl: "https://steamcommunity.com/tradeoffer/new/?partner=1&token=x",
	...o,
});

describe("the bot's offer in the order window", () => {
	test("without one: the steps with the code, also while the bot sends offers", () => {
		expect(offerView(order(null), false)).toBeNull();
		expect(offerView(order(null), true)).toBeNull();
		expect(orderSteps(order(null))).toBe(ORDER_STEPS);
	});

	test("on its way, also while the bot is away", () => {
		for (const state of ["wanted", "sending"] as const) {
			expect(offerView(order({ state }), true)).toMatchObject({
				ask: null,
				byCode: false,
				offerId: null,
				title: "Sending your trade offer",
			});
		}
		expect(offerView(order({}), false)?.description).toContain(
			"send the items yourself"
		);
	});

	test("waiting on Steam: its number, what it asks for, and no second one", () => {
		const view = offerView(order({ state: "sent", tradeOfferId: "71" }), true);
		expect(view).toMatchObject({
			ask: null,
			byCode: false,
			offerId: "71",
			title: "Your trade offer is waiting for you",
		});
		expect(view?.description).toContain("nothing else");
		expect(orderSteps(order({ state: "sent" }))[0]).toBe("Waiting for you");
	});

	test("taken back: no link to accept it, the code instead, and a way back", () => {
		const taken = order({ state: "cancelling", tradeOfferId: "71" });
		expect(offerView(taken, true)).toMatchObject({
			ask: LET_BOT_SEND,
			byCode: true,
			offerId: null,
		});
		expect(offerView(taken, false)?.ask).toBeNull();
		expect(orderSteps(taken)).toBe(ORDER_STEPS);
	});

	test("gone: says why, and offers a new one while the bot sends them", () => {
		const gone = (reason: string, sends = true) =>
			offerView(order({ message: "Why.", reason, state: "closed" }), sends);
		expect(gone("STEAM_DECLINED")).toMatchObject({
			ask: "Ask for a new offer",
			byCode: false,
			description: "Why.",
			title: "You declined the trade offer",
		});
		expect(gone("STEAM_EXPIRED")?.title).toBe("The trade offer has expired");
		expect(gone("OTHER")?.title).toBe("The trade offer is gone");
		expect(gone("STEAM_DECLINED", false)).toMatchObject({
			ask: null,
			byCode: true,
		});
	});

	test("not sent: the code is open; the trade link is shown when it may be wrong", () => {
		const failed = order({ reason: "NO_TRADE_LINK", state: "failed" });
		expect(offerView(failed, true)).toMatchObject({
			ask: "Ask for a new offer",
			byCode: true,
		});
		expect(linkInDoubt(failed)).toBe(true);
		expect(
			linkInDoubt(order({ reason: "BACKPACK_PRIVATE", state: "failed" }))
		).toBe(false);
	});

	test("nothing once the order is settled", () => {
		expect(
			offerView(order({ state: "sent" }, { status: "accepted" }), true)
		).toBeNull();
	});

	test("paid twice is said also when the order is done", () => {
		const twice = { message: "Came twice.", state: "extra" } as const;
		expect(extraNotice(order(twice, { status: "fulfilled" }))).toEqual({
			message: "Came twice.",
			title: "You paid twice",
		});
		const late = { ...twice, reason: "PAID_LATE" };
		expect(extraNotice(order(late))?.title).toBe(
			"Staff will check your payment"
		);
		expect(extraNotice(order({ message: "Why.", state: "closed" }))).toBeNull();
	});
});

describe("whether the bot can send an offer", () => {
	const config = (
		o: Partial<TradebotConfig>
	): NonNullable<Parameters<typeof sendsFor>[1]> => ({
		botOffersOff: null,
		botOnline: true,
		botSendsOffers: true,
		mode: "bot",
		...o,
	});
	const off = (botOffersOff: TradebotConfig["botOffersOff"]) =>
		config({ botOffersOff, botSendsOffers: false });

	test("each reason has its own words, and none while it sends them", () => {
		expect(whyNoOffer(config({}))).toBeNull();
		for (const why of ["busy", "off", "offline"] as const) {
			expect(whyNoOffer(off(why))).toBe(why);
		}
		expect(whyNoOffer(undefined)).toBe("off");
		expect(new Set(Object.values(NO_OFFER_TEXT)).size).toBe(3);
	});

	test("an order's own offer does not make the bot busy for it", () => {
		for (const state of ["wanted", "sending", "sent", "cancelling"] as const) {
			expect(sendsFor(order({ state }), off("busy"))).toBe(true);
			expect(sendsFor(order({ state }), off("off"))).toBe(false);
		}
		const gone = [null, { state: "closed" }, { state: "failed" }] as const;
		for (const other of gone) {
			expect(sendsFor(order(other), off("busy"))).toBe(false);
			expect(sendsFor(order(other), config({}))).toBe(true);
		}
		expect(sendsFor(order({}), config({ botOnline: false }))).toBe(false);
		expect(sendsFor(order({}), undefined)).toBe(false);
	});
});

describe("the backpack before an order", () => {
	const items = { keys: 1, refined: 8 };

	test("a private one, or too few items", () => {
		expect(
			backpackNotice({ ...items, status: "private" }, "keys", 1)?.title
		).toBe("Your Steam inventory is private");
		expect(
			backpackNotice({ ...items, status: "ok" }, "keys", 2)?.message
		).toContain("This trade needs 2 keys.");
	});

	test("says nothing when it fits, or when Steam did not answer", () => {
		expect(backpackNotice({ ...items, status: "ok" }, "refined", 8)).toBeNull();
		expect(
			backpackNotice({ ...items, status: "unknown" }, "refined", 9)
		).toBeNull();
		expect(backpackNotice(undefined, "keys", 1)).toBeNull();
	});
});
