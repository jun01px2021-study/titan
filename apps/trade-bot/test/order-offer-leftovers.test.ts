// Offers for orders when something went wrong before: a slow start, two offers
// for one order, one that no order knows, a restart while the server is away.
import { describe, expect, test } from "bun:test";

import { OfferState } from "../src/validator";
import { MINUTE, setup } from "./fake-order-offers";
import { keys } from "./fixtures";

describe("a send Steam did not answer", () => {
	test("the ten minutes start at the send, however long it took to get there", async () => {
		const { backend, clock, sender, steam } = setup();
		steam.sendMode = "failed";
		backend.onReady = () => {
			clock.now += 9 * MINUTE;
		};
		const row = backend.add();
		await sender.tick();
		clock.now += 9 * MINUTE;
		await sender.tick();
		expect(row.state).toBe("sending");
		clock.now += 2 * MINUTE;
		await sender.tick();
		expect(row).toMatchObject({ reason: "STEAM_UNAVAILABLE", state: "failed" });
	});

	test("Steam shows it after that and it is accepted: staff are told, once", async () => {
		const { alerts, backend, clock, paid, sender, steam } = setup();
		steam.sendMode = "failed";
		const row = backend.add();
		await sender.tick();
		clock.now += 11 * MINUTE;
		await sender.tick();
		expect(row.state).toBe("failed");
		steam.put({ message: row.message, state: OfferState.Accepted });
		for (let look = 0; look < 3; look += 1) {
			clock.now += 11 * MINUTE;
			// biome-ignore lint/performance/noAwaitInLoops: one look after the other
			await sender.tick();
		}
		expect(alerts).toEqual(["order_offer.unknown_accepted"]);
		expect(paid).toHaveLength(0);
	});
});

describe("accepted offers no order knows", () => {
	test("one of an order is no alarm, also after a restart", async () => {
		const { alerts, backend, clock, sender, start, steam } = setup();
		const row = backend.add();
		await sender.tick();
		steam.set(row.tradeOfferId, OfferState.Accepted);
		await sender.tick();
		clock.now += 11 * MINUTE;
		await start().tick();
		expect(backend.calls).toContain("known");
		expect(alerts).toEqual([]);
	});

	test("no answer from the server: asked again at the next look", async () => {
		const { alerts, backend, clock, sender, steam } = setup();
		steam.put({ message: "hello", state: OfferState.Accepted });
		backend.down.add("known");
		await sender.tick();
		expect(alerts).toEqual([]);
		backend.down.clear();
		clock.now += 11 * MINUTE;
		await sender.tick();
		expect(alerts).toEqual(["order_offer.unknown_accepted"]);
	});

	test("switched off and never used: Steam is not asked", async () => {
		const { alerts, backend, start, steam } = setup();
		steam.put({ message: "hello", state: OfferState.Accepted });
		await start(false).tick();
		expect(backend.calls).toEqual(["open"]);
		expect(alerts).toEqual([]);
	});
});

describe("two offers for one order", () => {
	test("both open and none recorded: one is kept, the other taken back", async () => {
		const { backend, open, start, steam } = setup();
		const row = backend.add({ state: "sending" });
		const first = steam.put({ message: row.message });
		steam.put({ message: row.message });
		await start().tick();
		expect(row).toMatchObject({ state: "sent", tradeOfferId: first.id });
		expect(open().map((o) => o.id)).toEqual([first.id]);
	});

	test("the second one is accepted: it pays, the open one is taken back", async () => {
		const { alerts, backend, open, paid, start, steam } = setup();
		const row = backend.add({ state: "sending" });
		steam.put({ message: row.message });
		const second = steam.put({
			message: row.message,
			state: OfferState.Accepted,
		});
		await start().tick();
		expect(paid.map((p) => p.tradeOfferId)).toEqual([second.id]);
		expect(open()).toHaveLength(0);
		expect(alerts).toEqual([]);
	});

	test("one the server never heard of is accepted: it pays the order", async () => {
		const { alerts, backend, open, paid, sender, steam } = setup();
		const row = backend.add();
		await sender.tick();
		const second = steam.put({
			message: row.message,
			state: OfferState.Accepted,
		});
		await sender.tick();
		expect(row.offerIds).toContain(second.id);
		expect(paid.map((p) => p.tradeOfferId)).toEqual([second.id]);
		expect(open()).toHaveLength(0);
		expect(alerts).toEqual([]);
	});

	test("both accepted: one pays, staff are told of the other", async () => {
		const { alerts, backend, paid, sender, steam } = setup();
		const row = backend.add();
		await sender.tick();
		const first = row.tradeOfferId;
		steam.set(first, OfferState.Accepted);
		steam.put({ message: row.message, state: OfferState.Accepted });
		await sender.tick();
		expect(paid.map((p) => p.tradeOfferId)).toEqual([first as string]);
		expect(alerts).toEqual(["order_offer.extra_payment"]);
	});

	test("the other cannot be taken back: staff are told", async () => {
		const { alerts, backend, paid, sender, steam } = setup();
		const row = backend.add();
		await sender.tick();
		steam.put({ message: row.message });
		steam.set(row.tradeOfferId, OfferState.Accepted);
		steam.cancelError = new Error("Offer is not active");
		await sender.tick();
		expect(paid).toHaveLength(1);
		expect(alerts).toEqual(["order_offer.extra_payment"]);
	});

	test("an accepted one with the same text that gives an item pays nothing", async () => {
		const { alerts, backend, paid, sender, steam } = setup();
		const row = backend.add();
		await sender.tick();
		const theft = steam.put({
			itemsToGive: keys(1),
			message: row.message,
			state: OfferState.Accepted,
		});
		await sender.tick();
		expect(paid).toHaveLength(0);
		expect(alerts).toEqual(["order_offer.mismatch"]);
		expect(row).toMatchObject({ state: "sent" });
		expect(await sender.owns(theft.id)).toBe(false);
	});
});

describe("a restart while the server is away", () => {
	test("an open offer is still ours; anything else is not", async () => {
		const { backend, sender, start, steam } = setup();
		const row = backend.add();
		await sender.tick();
		const sending = backend.add({ state: "sending" });
		const unrecorded = steam.put({ message: sending.message });
		const restarted = start();
		await restarted.load();
		backend.down.add("all");
		expect(await restarted.owns(row.tradeOfferId as string)).toBe(true);
		expect(await restarted.owns(unrecorded.id)).toBe(true);
		const foreign = steam.put({ message: "hello" });
		expect(await restarted.owns(foreign.id)).toBe(false);
		const theft = steam.put({ itemsToGive: keys(1), message: row.message });
		expect(await restarted.owns(theft.id)).toBe(false);
	});

	test("a start without an answer goes on: the next look asks again", async () => {
		const { backend, sender, start } = setup();
		const row = backend.add();
		await sender.tick();
		const restarted = start();
		backend.down.add("open");
		await restarted.load();
		backend.down.clear();
		expect(await restarted.owns(row.tradeOfferId as string)).toBe(true);
	});
});
