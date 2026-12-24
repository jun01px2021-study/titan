// The alarm for an order whose items the bot has, but that still has no credit.
import { describe, expect, test } from "bun:test";

import type { UnfulfilledOrder } from "../src/backend";
import { LateCredit } from "../src/late-credit";
import { OfferProcessor } from "../src/processor";
import { FakeBackend } from "./fake-backend";
import { captureLogger, FakeSteam, offer } from "./fixtures";

const MINUTE = 60_000;

function setup() {
	const backend = new FakeBackend();
	const steam = new FakeSteam();
	const clock = { ms: Date.now() };
	const alerts: { event: string; fields: Record<string, unknown> }[] = [];
	const processor = new OfferProcessor({
		acceptWaitMs: 0,
		alert: (event, fields) => alerts.push({ event, fields }),
		backend,
		escrowPolicy: "decline",
		logger: captureLogger().logger,
		now: () => clock.ms,
		retryBaseMs: 1,
		retryMaxMs: 5,
		sleep: () => Promise.resolve(),
		steam,
	});
	/** The next look at the open orders, some minutes later. */
	const after = async (minutes: number) => {
		clock.ms += minutes * MINUTE;
		await processor.reconcile();
	};
	/** The clock moves on without a new look at the orders. */
	const wait = (minutes: number) => {
		clock.ms += minutes * MINUTE;
		processor.checkLate();
	};
	return { after, alerts, backend, processor, steam, wait };
}

const order = (over: Partial<UnfulfilledOrder> = {}): UnfulfilledOrder => ({
	acceptedAt: new Date(0).toISOString(),
	count: 2,
	give: "keys",
	id: "order1",
	status: "accepted",
	steamId: "76561198000000002",
	tradeOfferId: "9001",
	...over,
});

function watch() {
	const clock = { ms: 0 };
	const alarms: Record<string, unknown>[] = [];
	const late = new LateCredit({
		alarm: (event, fields) => alarms.push({ event, ...fields }),
		now: () => clock.ms,
	});
	return { alarms, clock, late };
}

describe("an accepted trade without credit", () => {
	test("alarms after five minutes, once, and the order is still paid later", async () => {
		const { after, alerts, backend, processor, steam } = setup();
		const paid = backend.addOrder();
		steam.backpack = new Set();
		const o = steam.add(offer());
		expect(await processor.handle(o)).toBe("pending");

		await after(0);
		await after(4);
		expect(alerts).toHaveLength(0);
		await after(1);
		expect(alerts).toEqual([
			{
				event: "offer.credit_late",
				fields: { minutes: 5, orderId: paid.id, tradeOfferId: o.id },
			},
		]);
		await after(5);
		expect(alerts).toHaveLength(1);

		steam.backpack = null;
		await after(5);
		expect(backend.fulfilled).toHaveLength(1);
		await after(60);
		expect(alerts).toHaveLength(1);
	});

	test("alarms between two looks at the orders, and not after the credit", async () => {
		const { after, alerts, backend, processor, steam, wait } = setup();
		backend.addOrder();
		steam.backpack = new Set();
		await processor.handle(steam.add(offer()));
		await after(1);
		wait(4);
		expect(alerts).toHaveLength(0);
		wait(1);
		expect(alerts.map((a) => a.event)).toEqual(["offer.credit_late"]);

		steam.backpack = null;
		await after(1);
		expect(backend.fulfilled).toHaveLength(1);
		wait(120);
		expect(alerts).toHaveLength(1);
	});

	test("a trade hold is no late credit", async () => {
		const { after, alerts, backend, processor, steam, wait } = setup();
		backend.addOrder();
		steam.acceptMode = "escrow";
		const o = steam.add(offer());
		expect(await processor.handle(o)).toBe("pending");
		await after(0);
		wait(60);
		await after(60);
		wait(60);
		expect(alerts).toHaveLength(0);
	});
});

describe("LateCredit", () => {
	test("counts from the time the backend knows, so a restart does not reset it", () => {
		const { alarms, clock, late } = watch();
		clock.ms = 4 * MINUTE;
		late.check(order());
		expect(alarms).toHaveLength(0);
		clock.ms = 7 * MINUTE;
		late.check(order());
		expect(alarms).toEqual([
			{
				event: "offer.credit_late",
				minutes: 7,
				orderId: "order1",
				tradeOfferId: "9001",
			},
		]);
	});

	test("repeats every hour while the order stays open", () => {
		const { alarms, clock, late } = watch();
		for (let m = 10; m <= 135; m += 5) {
			clock.ms = m * MINUTE;
			late.check(order());
		}
		expect(alarms.map((a) => a.minutes)).toEqual([10, 70, 130]);
	});

	test("a held offer counts from the first look after staff accepted it", () => {
		const { alarms, clock, late } = watch();
		clock.ms = 600 * MINUTE;
		late.clear(order({ status: "held" }));
		clock.ms = 603 * MINUTE;
		late.check(order({ status: "held" }));
		expect(alarms).toHaveLength(0);
		clock.ms = 605 * MINUTE;
		late.check(order({ status: "held" }));
		expect(alarms).toHaveLength(1);
	});

	test("a paused, cleared or settled order never alarms between two looks", () => {
		const { alarms, clock, late } = watch();
		late.check(order());
		late.check(order({ tradeOfferId: "9002" }));
		late.check(order({ tradeOfferId: "9003" }));
		late.pause("9001");
		late.clear(order({ tradeOfferId: "9002" }));
		late.forget("9003");
		clock.ms = 30 * MINUTE;
		late.tick();
		expect(alarms).toHaveLength(0);
		late.check(order());
		expect(alarms).toHaveLength(1);
	});

	test("forgets offers that left the list", () => {
		const { alarms, clock, late } = watch();
		clock.ms = 10 * MINUTE;
		late.check(order());
		late.keepOnly([]);
		clock.ms = 11 * MINUTE;
		late.check(order());
		expect(alarms).toHaveLength(2);
	});
});
