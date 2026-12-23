// Offers the bot sends for orders: off by default, they ask for exactly the
// order and give nothing, and an order never has two of them open.
import { describe, expect, test } from "bun:test";

import { BackendError } from "../src/backend";
import type { PaidOrder } from "../src/order-offer-backend";
import { OrderOfferSender } from "../src/order-offers";
import {
	NotSentError,
	PrivateBackpackError,
	type SentOrderOffer,
} from "../src/steam-order-offers";
import { OfferState } from "../src/validator";
import { FakeOrderBackend, FakeOrderSteam } from "./fake-order-offers";
import { captureLogger, key, keys, metals, OTHER, PARTNER } from "./fixtures";

const MINUTE = 60_000;

function setup() {
	const backend = new FakeOrderBackend();
	const steam = new FakeOrderSteam();
	const { logger } = captureLogger();
	const alerts: string[] = [];
	const paid: PaidOrder[] = [];
	const clock = { now: Date.now(), paused: false };
	backend.now = () => clock.now;
	/** A new sender knows nothing of the last one: the bot after a restart. */
	const start = (enabled = true) =>
		new OrderOfferSender({
			alert: (event) => alerts.push(event),
			backend,
			enabled,
			logger,
			now: () => clock.now,
			onAccepted: (order) => paid.push(order),
			paused: () => clock.paused,
			retryBaseMs: 1,
			sleep: () => Promise.resolve(),
			steam,
		});
	const open = () =>
		[...steam.offers.values()].filter((o) => o.state === OfferState.Active);
	return { alerts, backend, clock, open, paid, sender: start(), start, steam };
}

describe("the switch", () => {
	test("off: nothing is claimed and nothing is sent", async () => {
		const { backend, start, steam } = setup();
		const row = backend.add();
		await start(false).tick();
		expect(backend.calls).not.toContain("claim");
		expect(steam.asked).toHaveLength(0);
		expect(row.state).toBe("wanted");
	});

	test("switched off with an offer out: a payment still counts, nothing new starts", async () => {
		const { backend, paid, sender, start, steam } = setup();
		const row = backend.add();
		await sender.tick();
		const next = backend.add();
		steam.set(row.tradeOfferId, OfferState.Accepted);
		await start(false).tick();
		expect(paid).toHaveLength(1);
		expect(next.state).toBe("wanted");
	});

	test("a full inventory or a stop starts nothing", async () => {
		const { backend, clock, sender, start, steam } = setup();
		backend.add();
		clock.paused = true;
		await sender.tick();
		clock.paused = false;
		const stopped = start();
		await stopped.stop(1);
		await stopped.tick();
		expect(steam.asked).toHaveLength(0);
	});
});

describe("the offer", () => {
	test("asks this player for exactly the order's items and gives nothing", async () => {
		const { alerts, backend, open, sender, steam } = setup();
		steam.pack = [
			...metals(3),
			key({ tradable: false }),
			key({ market_hash_name: "Name Tag" }),
			...keys(4),
		];
		const row = backend.add({ count: 3 });
		await sender.tick();
		const [offer] = open();
		expect(offer).toMatchObject({
			itemsToGive: [],
			message: row.message,
			partner: PARTNER,
		});
		expect(offer?.itemsToReceive.map((i) => i.assetid)).toEqual(
			steam.pack.slice(5, 8).map((i) => i.assetid)
		);
		expect(row).toMatchObject({ state: "sent", tradeOfferId: offer?.id });
		expect(alerts).toEqual([]);
	});

	test("Refined Metal is asked for by the same rule", async () => {
		const { backend, open, sender, steam } = setup();
		steam.pack = [...keys(3), ...metals(6)];
		backend.add({ count: 5, give: "refined" });
		await sender.tick();
		expect(open()[0]?.itemsToReceive).toEqual(steam.pack.slice(3, 8));
	});

	test.each<[string, Partial<SentOrderOffer>]>([
		["gives an item", { itemsToGive: keys(1) }],
		["asks for one item too many", { itemsToReceive: keys(3) }],
		["asks for another kind", { itemsToReceive: metals(2) }],
		["went to someone else", { partner: OTHER }],
	])("one that %s is taken back at once, with an alarm", async (_, shape) => {
		const { alerts, backend, open, paid, sender, steam } = setup();
		steam.shape = shape;
		const row = backend.add();
		await sender.tick();
		expect(open()).toHaveLength(0);
		expect(row).toMatchObject({ reason: "SEND_FAILED", state: "closed" });
		expect(alerts).toEqual(["order_offer.mismatch"]);
		expect(paid).toHaveLength(0);
	});

	test("one that waits for a confirmation is taken back: it would give something", async () => {
		const { alerts, backend, sender, steam } = setup();
		steam.shape = { state: OfferState.CreatedNeedsConfirmation };
		const row = backend.add();
		await sender.tick();
		expect(row).toMatchObject({
			reason: "CONFIRMATION_REQUIRED",
			state: "closed",
		});
		expect(alerts).toEqual(["order_offer.needs_confirmation"]);
	});

	test("an accepted offer that gives an item pays nothing", async () => {
		const { alerts, backend, paid, sender, steam } = setup();
		const row = backend.add();
		await sender.tick();
		steam.put({
			id: row.tradeOfferId as string,
			itemsToGive: keys(1),
			message: row.message,
			state: OfferState.Accepted,
		});
		await sender.tick();
		expect(paid).toHaveLength(0);
		expect(alerts).toContain("order_offer.mismatch");
	});
});

describe("no offer, with the reason for the player", () => {
	type Steam = ReturnType<typeof setup>["steam"];
	test.each<[string, (steam: Steam) => void]>([
		[
			"PRIVATE_BACKPACK",
			(steam) => {
				steam.packError = new PrivateBackpackError();
			},
		],
		[
			"ITEMS_MISSING",
			(steam) => {
				steam.pack = [...keys(1), key({ tradable: false }), ...metals(4)];
			},
		],
		[
			"TRADE_HOLD",
			(steam) => {
				steam.hold = { me: 0, them: 15 };
			},
		],
		[
			"BOT_ESCROW",
			(steam) => {
				steam.hold = { me: 3, them: 0 };
			},
		],
		[
			"SEND_FAILED",
			(steam) => {
				steam.packError = new Error("This Trade URL is no longer valid");
			},
		],
		[
			"STEAM_UNAVAILABLE",
			(steam) => {
				steam.packError = new Error("HTTP error 502");
			},
		],
		[
			"STEAM_UNAVAILABLE",
			(steam) => {
				steam.listError = new Error("HTTP error 502");
			},
		],
	])("%s: nothing is sent", async (reason, arrange) => {
		const { backend, sender, steam } = setup();
		arrange(steam);
		const row = backend.add();
		await sender.tick();
		expect(row).toMatchObject({ reason, state: "failed" });
		expect(steam.asked).toHaveLength(0);
	});

	test.each([
		new NotSentError("not exactly the chosen items"),
		Object.assign(new Error("Steam said no"), { eresult: 26 }),
	])(
		"a send refused for sure (%p): the player can ask again",
		async (error) => {
			const { backend, open, sender, steam } = setup();
			steam.sendMode = "failed";
			steam.sendError = error;
			const row = backend.add();
			await sender.tick();
			expect(row).toMatchObject({ reason: "SEND_FAILED", state: "failed" });
			steam.sendMode = "ok";
			row.state = "wanted";
			await sender.tick();
			expect(row).toMatchObject({ state: "sent" });
			expect(open()).toHaveLength(1);
		}
	);
});

describe("never two offers for one order", () => {
	test("looks that overlap or repeat send one", async () => {
		const { backend, sender, start, steam } = setup();
		backend.add();
		await Promise.all([sender.tick(), sender.tick(), start().tick()]);
		await sender.tick();
		expect(steam.asked).toHaveLength(1);
	});

	test("Steam did not answer the send: the offer is found, not sent again", async () => {
		const { backend, open, sender, steam } = setup();
		steam.sendMode = "lost";
		const row = backend.add();
		await sender.tick();
		expect(row.state).toBe("sending");
		await sender.tick();
		expect(row).toMatchObject({ state: "sent", tradeOfferId: open()[0]?.id });
		expect(steam.asked).toHaveLength(1);
	});

	test("Steam shows no such offer for ten minutes: it was never made", async () => {
		const { backend, clock, sender, steam } = setup();
		steam.sendMode = "failed";
		const row = backend.add();
		await sender.tick();
		clock.now += 9 * MINUTE;
		await sender.tick();
		expect(row.state).toBe("sending");
		clock.now += 2 * MINUTE;
		await sender.tick();
		expect(row).toMatchObject({ reason: "STEAM_UNAVAILABLE", state: "failed" });
		expect(steam.asked).toHaveLength(1);
	});

	test("a restart in the middle of a send goes on with the same offer", async () => {
		const { backend, open, sender, start, steam } = setup();
		backend.down.add("sent");
		const row = backend.add();
		await sender.tick();
		expect(row).toMatchObject({ state: "sending", tradeOfferId: null });
		backend.down.clear();
		const restarted = start();
		await restarted.tick();
		await restarted.tick();
		expect(row).toMatchObject({ state: "sent", tradeOfferId: open()[0]?.id });
		expect(steam.asked).toHaveLength(1);
	});

	test("a number the server did not take is told again", async () => {
		const { backend, sender, steam } = setup();
		backend.down.add("sent");
		const row = backend.add();
		await sender.tick();
		backend.down.clear();
		await sender.tick();
		expect(row.state).toBe("sent");
		expect(steam.asked).toHaveLength(1);
	});

	test("a number the server refuses is taken back, with an alarm", async () => {
		const { alerts, backend, open, sender } = setup();
		backend.refusal = new BackendError(409, "OFFER_ORDER_MISMATCH", "no");
		backend.add();
		await sender.tick();
		expect(open()).toHaveLength(0);
		expect(alerts).toEqual(["order_offer.refused"]);
	});

	test("asked again: an older offer that is still open is used", async () => {
		const { backend, sender, steam } = setup();
		const row = backend.add();
		const older = steam.put({ message: row.message });
		await sender.tick();
		expect(row).toMatchObject({ state: "sent", tradeOfferId: older.id });
		expect(steam.asked).toHaveLength(0);
	});
});

describe("how it ends", () => {
	async function sent() {
		const all = setup();
		const row = all.backend.add();
		await all.sender.tick();
		return { ...all, row };
	}

	test("accepted: the order is claimed with this offer, once", async () => {
		const { paid, row, sender, steam } = await sent();
		const { tradeOfferId } = row;
		steam.set(tradeOfferId, OfferState.Accepted);
		await sender.tick();
		await sender.tick();
		expect(paid).toEqual([
			{
				count: 2,
				give: "keys",
				orderId: row.orderId,
				tradeOfferId: tradeOfferId as string,
			},
		]);
	});

	test.each([
		["STEAM_DECLINED", OfferState.Declined],
		["STEAM_EXPIRED", OfferState.Expired],
	])("%s: the offer is closed and nothing is paid", async (reason, state) => {
		const { paid, row, sender, steam } = await sent();
		steam.set(row.tradeOfferId, state);
		await sender.tick();
		expect(row).toMatchObject({ reason, state: "closed" });
		expect(paid).toHaveLength(0);
		expect(steam.asked).toHaveLength(1);
	});

	test("the order was cancelled: the offer is taken back", async () => {
		const { open, row, sender } = await sent();
		row.cancel = true;
		await sender.tick();
		expect(open()).toHaveLength(0);
		expect(row).toMatchObject({ reason: "NOT_NEEDED", state: "closed" });
	});

	test("cancelled right before the send: no offer is made", async () => {
		const { backend, sender, steam } = setup();
		const row = backend.add();
		backend.onReady = () => {
			row.cancel = true;
		};
		await sender.tick();
		expect(steam.asked).toHaveLength(0);
		expect(row).toMatchObject({ reason: "NOT_NEEDED", state: "failed" });
	});

	test("the server does not say if it is still wanted: no offer is made", async () => {
		const { backend, sender, steam } = setup();
		backend.down.add("ready");
		backend.add();
		await sender.tick();
		expect(steam.asked).toHaveLength(0);
	});

	test("accepted in the same moment as the cancel: the payment counts", async () => {
		const { paid, row, sender, steam } = await sent();
		row.cancel = true;
		steam.cancelError = new Error("Offer is not active");
		await sender.tick();
		expect(row.state).toBe("sent");
		steam.set(row.tradeOfferId, OfferState.Accepted);
		await sender.tick();
		expect(paid).toHaveLength(1);
	});

	test("paid with the code as well: staff are told, the order is not paid twice", async () => {
		const { alerts, paid, row, sender, steam } = await sent();
		row.paidWith = "123";
		row.cancel = true;
		steam.set(row.tradeOfferId, OfferState.Accepted);
		await sender.tick();
		expect(paid).toHaveLength(0);
		expect(row.state).toBe("extra");
		expect(alerts).toEqual(["order_offer.extra_payment"]);
	});
});

describe("an offer sent from the account that the bot did not make", () => {
	test("is never taken for one of an order", async () => {
		const { backend, sender, steam } = setup();
		const row = backend.add();
		await sender.tick();
		expect(await sender.owns(row.tradeOfferId as string)).toBe(true);
		// Someone else's, also with nothing to give or the text of no open order.
		const foreign = steam.put({ message: "hello" });
		expect(await sender.owns(foreign.id)).toBe(false);
		expect(await sender.owns("404")).toBe(false);
	});

	test("one that gives an item is refused even with the text of an order", async () => {
		const { backend, sender, steam } = setup();
		const row = backend.add({ state: "sending" });
		const theft = steam.put({ itemsToGive: keys(1), message: row.message });
		row.offerIds.push(theft.id);
		expect(await sender.owns(theft.id)).toBe(false);
	});

	test("no answer from Steam or the server counts as not ours", async () => {
		const { backend, sender, start, steam } = setup();
		const row = backend.add();
		await sender.tick();
		backend.down.add("known");
		expect(await start().owns(row.tradeOfferId as string)).toBe(false);
		backend.down.clear();
		expect(await start().owns(row.tradeOfferId as string)).toBe(true);
		steam.offers.clear();
		expect(await start().owns(row.tradeOfferId as string)).toBe(false);
	});

	test("sent right before a crash: the text says which order it is for", async () => {
		const { backend, start, steam } = setup();
		const row = backend.add({ state: "sending" });
		const offer = steam.put({ message: row.message });
		expect(await start().owns(offer.id)).toBe(true);
	});
});
