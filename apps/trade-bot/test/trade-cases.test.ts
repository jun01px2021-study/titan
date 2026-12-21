// Trade cases of #1253 end to end with a fake Steam and a fake backend that
// mirrors the server's rules: Steam escrow after accept (held), credit only
// once the items are in the bot's backpack (pending), a failed offer state
// with its own player reason, and a reversal after payment (rollback status,
// or an offer that turned InvalidItems/Canceled after it was accepted).
import { describe, expect, test } from "bun:test";

import { OfferProcessor } from "../src/processor";
import { OfferState, TradeStatus } from "../src/validator";
import { FakeBackend } from "./fake-backend";
import { captureLogger, FakeSteam, offer } from "./fixtures";

function setup() {
	const backend = new FakeBackend();
	const steam = new FakeSteam();
	const { lines, logger } = captureLogger();
	const alerts: { event: string; fields: Record<string, unknown> }[] = [];
	const processor = new OfferProcessor({
		acceptWaitMs: 10_000,
		alert: (event, fields) => alerts.push({ event, fields }),
		backend,
		escrowPolicy: "decline",
		logger,
		retryBaseMs: 1,
		retryMaxMs: 5,
		sleep: () => Promise.resolve(),
		steam,
	});
	const audits = (event: string) =>
		lines.filter((l) => l.audit === true && l.event === event);
	return { alerts, audits, backend, processor, steam };
}

describe("#1253 held: Steam puts the accepted trade in escrow", () => {
	test("no credit while InEscrow; the player is told; paid once Steam completes", async () => {
		const { audits, backend, processor, steam } = setup();
		const order = backend.addOrder();
		steam.acceptMode = "escrow";
		const o = steam.add(offer());

		expect(await processor.handle(o)).toBe("pending");
		expect(backend.fulfilled).toHaveLength(0);
		expect(backend.callsOf("markEscrow")).toHaveLength(1);
		expect(backend.callsOf("markEscrow")[0]?.args).toMatchObject({
			orderId: order.id,
			tradeOfferId: o.id,
		});
		expect(audits("offer.in_escrow")).toHaveLength(1);

		// still held at the next check: told again (the server keeps it once)
		await processor.reconcile();
		expect(backend.fulfilled).toHaveLength(0);

		// the hold ends and Steam finishes the trade
		steam.staffAccept(o.id);
		await processor.reconcile();
		expect(backend.fulfilled).toHaveLength(1);
		expect(backend.orders.get(order.id)?.status).toBe("fulfilled");
	});
});

describe("#1253 pending: credit waits for the items in the bot's backpack", () => {
	test("Complete trade but items not in the backpack → no credit; paid once they show up", async () => {
		const { audits, backend, processor, steam } = setup();
		const order = backend.addOrder();
		steam.backpack = new Set();
		const o = steam.add(offer());

		expect(await processor.handle(o)).toBe("pending");
		expect(backend.fulfilled).toHaveLength(0);
		expect(audits("offer.not_in_backpack")).toHaveLength(1);
		expect(audits("offer.not_in_backpack")[0]).toMatchObject({
			reason: "NOT_IN_BACKPACK",
		});

		steam.backpack = new Set(o.itemsToReceive.map((i) => `9${i.assetid}`));
		await processor.reconcile();
		expect(backend.fulfilled).toHaveLength(1);
		expect(backend.callsOf("fulfil").at(-1)?.args).toMatchObject({
			offerState: OfferState.Accepted,
			tradeStatus: TradeStatus.Complete,
		});
		expect(backend.orders.get(order.id)?.status).toBe("fulfilled");
	});

	test("an offer that fails on Steam after accept is released with its own reason", async () => {
		const { backend, processor, steam } = setup();
		backend.addOrder();
		steam.acceptMode = "steam-declines";
		const o = steam.add(offer());

		expect(await processor.handle(o)).toBe("released");
		expect(backend.callsOf("release")[0]?.args).toMatchObject({
			reason: "STEAM_INVALID_ITEMS",
			tradeOfferId: o.id,
		});
		expect(backend.fulfilled).toHaveLength(0);
	});
});

describe("#1253 reversed: Steam takes a paid trade back", () => {
	test("rollback status after payment → reversed and alerted", async () => {
		const { alerts, backend, processor, steam } = setup();
		backend.addOrder();
		const o = steam.add(offer());
		expect(await processor.handle(o)).toBe("fulfilled");

		steam.tradeStatus.set(o.id, TradeStatus.EscrowRollback);
		await processor.verifyPayments();
		expect(backend.payments.get(o.id)?.reversed).toBe(true);
		expect(alerts.map((a) => a.event)).toEqual(["payment.reversed"]);
	});

	test("offer turns InvalidItems after it was accepted and paid → reversed with the offer state", async () => {
		const { alerts, backend, processor, steam } = setup();
		backend.addOrder();
		const o = steam.add(offer());
		expect(await processor.handle(o)).toBe("fulfilled");

		await processor.verifyPayments();
		expect(backend.payments.get(o.id)?.reversed).toBe(false);

		const live = steam.offers.get(o.id);
		if (live) {
			live.state = OfferState.InvalidItems;
		}
		await processor.verifyPayments();
		expect(backend.callsOf("verifyPayment").at(-1)?.args).toMatchObject({
			offerState: OfferState.InvalidItems,
			tradeOfferId: o.id,
		});
		expect(backend.payments.get(o.id)?.reversed).toBe(true);
		expect(alerts.at(-1)).toMatchObject({
			event: "payment.reversed",
			fields: { offerState: "InvalidItems" },
		});
	});
});
