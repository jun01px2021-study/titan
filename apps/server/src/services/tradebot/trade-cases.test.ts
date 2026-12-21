// Trade cases of #1253 (pure: no database): what each Steam offer state and
// trade status means for credit, the trade hold check before an order, and
// the player's message for every case.
import { describe, expect, test } from "bun:test";

import { TradebotError } from "./errors";
import { DECLINE_MESSAGES, tradeHoldMessage } from "./messages";
import {
	assertNoTradeHold,
	fetchTradeHold,
	holdSecondsOf,
	type TradeHold,
	tradeTokenOf,
} from "./trade-hold";
import {
	creditAllowed,
	creditRuleOf,
	OFFER_STATE,
	OFFER_STATE_RULES,
	reversalOf,
	TRADE_STATUS,
} from "./trade-states";

const STEAM_ID = "76561198000000000";
const TRADE_URL =
	"https://steamcommunity.com/tradeoffer/new/?partner=39734272&token=AbC-12_x";
const NOW = new Date("2026-12-21T12:00:00.000Z");

const steamAnswer =
	(body: unknown, status = 200) =>
	() =>
		Promise.resolve(new Response(JSON.stringify(body), { status }));

describe("credit rules per Steam state", () => {
	test("only an Accepted offer with a Complete exchange pays", () => {
		expect(
			creditAllowed({
				offerState: OFFER_STATE.Accepted,
				tradeStatus: TRADE_STATUS.Complete,
			})
		).toBe(true);
		for (const offerState of [
			OFFER_STATE.Active,
			OFFER_STATE.InEscrow,
			OFFER_STATE.CreatedNeedsConfirmation,
		]) {
			expect(
				creditAllowed({ offerState, tradeStatus: TRADE_STATUS.Complete })
			).toBe(false);
		}
		for (const tradeStatus of [
			TRADE_STATUS.InEscrow,
			TRADE_STATUS.Committed,
			TRADE_STATUS.Failed,
		]) {
			expect(
				creditAllowed({ offerState: OFFER_STATE.Accepted, tradeStatus })
			).toBe(false);
		}
	});

	test("every offer state has a rule and a player message", () => {
		for (const state of Object.values(OFFER_STATE)) {
			const rule = OFFER_STATE_RULES[state];
			expect(rule).toBeDefined();
			expect(DECLINE_MESSAGES[rule?.code ?? ""]).toBeString();
		}
		expect(creditRuleOf(OFFER_STATE.Active)).toBe("wait");
		expect(creditRuleOf(OFFER_STATE.InEscrow)).toBe("wait");
		expect(creditRuleOf(OFFER_STATE.CreatedNeedsConfirmation)).toBe("wait");
		expect(creditRuleOf(OFFER_STATE.Declined)).toBe("never");
		expect(creditRuleOf(99)).toBe("never");
	});

	test("reversal: rollback statuses and offers that turned bad after accept", () => {
		expect(
			reversalOf({
				offerState: OFFER_STATE.Accepted,
				tradeStatus: TRADE_STATUS.Complete,
			})
		).toBeNull();
		expect(reversalOf({ tradeStatus: TRADE_STATUS.FullSupportRollback })).toBe(
			"trade FullSupportRollback"
		);
		expect(reversalOf({ tradeStatus: TRADE_STATUS.EscrowRollback })).toBe(
			"trade EscrowRollback"
		);
		expect(
			reversalOf({
				offerState: OFFER_STATE.InvalidItems,
				tradeStatus: TRADE_STATUS.Complete,
			})
		).toBe("offer InvalidItems after accept");
		expect(
			reversalOf({
				offerState: OFFER_STATE.Canceled,
				tradeStatus: TRADE_STATUS.Complete,
			})
		).toBe("offer Canceled after accept");
	});
});

describe("trade hold before an order", () => {
	test("the token of the player's own trade link only", () => {
		expect(tradeTokenOf(TRADE_URL, STEAM_ID)).toBe("AbC-12_x");
		expect(tradeTokenOf(TRADE_URL, "76561198000000001")).toBeNull();
		expect(tradeTokenOf("", STEAM_ID)).toBeNull();
	});

	test("Steam's answer: their_escrow seconds", () => {
		expect(
			holdSecondsOf({
				response: { their_escrow: { escrow_end_duration_seconds: 1_296_000 } },
			})
		).toBe(1_296_000);
		expect(
			holdSecondsOf({
				response: { their_escrow: { escrow_end_duration_seconds: "0" } },
			})
		).toBe(0);
		expect(holdSecondsOf({ response: {} })).toBeNull();
		expect(holdSecondsOf(null)).toBeNull();
	});

	test("held: 15 days, refused with the days and how to end it", async () => {
		const hold = await fetchTradeHold(
			{ apiKey: "k", steamId: STEAM_ID, token: "AbC-12_x" },
			steamAnswer({
				response: { their_escrow: { escrow_end_duration_seconds: 1_296_000 } },
			}),
			NOW
		);
		expect(hold).toMatchObject({
			days: 15,
			endsAt: "2027-01-05T12:00:00.000Z",
			status: "held",
		});
		let error: unknown;
		try {
			assertNoTradeHold(hold);
		} catch (caught) {
			error = caught;
		}
		expect(error).toBeInstanceOf(TradebotError);
		expect(error).toMatchObject({ code: "TRADE_HOLD", status: 409 });
		expect((error as Error).message).toBe(tradeHoldMessage(15));
		expect(tradeHoldMessage(15)).toContain("15 days");
	});

	test("clear: instant trades go ahead", async () => {
		const hold = await fetchTradeHold(
			{ apiKey: "k", steamId: STEAM_ID, token: "AbC-12_x" },
			steamAnswer({
				response: { their_escrow: { escrow_end_duration_seconds: 0 } },
			}),
			NOW
		);
		expect(hold).toMatchObject({ days: 0, endsAt: null, status: "clear" });
		expect(() => assertNoTradeHold(hold)).not.toThrow();
	});

	test("unknown: Steam down or rate limited → the order goes ahead, the bot checks at the offer", async () => {
		const limited = await fetchTradeHold(
			{ apiKey: "k", steamId: STEAM_ID, token: "AbC-12_x" },
			steamAnswer({}, 429),
			NOW
		);
		expect(limited).toMatchObject({
			reason: "STEAM_RATE_LIMIT",
			status: "unknown",
		});
		const down = await fetchTradeHold(
			{ apiKey: "k", steamId: STEAM_ID, token: "AbC-12_x" },
			() => Promise.reject(new Error("ECONNRESET")),
			NOW
		);
		expect(down).toMatchObject({
			reason: "STEAM_UNAVAILABLE",
			status: "unknown",
		});
		const unknown: TradeHold = down;
		expect(() => assertNoTradeHold(unknown)).not.toThrow();
	});
});
