// Item withdrawals (#524): exactly the assets the player chose, or nothing. What
// is held for another withdrawal never pays a metal one.
import { describe, expect, test } from "bun:test";

import { BackendClient, BackendError } from "../src/backend";
import type { PayoutItem } from "../src/payout-backend";
import { PayoutSender } from "../src/payouts";
import { canonicalRequest, signCanonical } from "../src/signing";
import { type OfferItem, OfferState } from "../src/validator";
import { FakePayoutBackend, FakePayoutSteam } from "./fake-payouts";
import { captureLogger, key, metals, OTHER, PARTNER } from "./fixtures";

const MINUTE = 60_000;
const DOWN = new BackendError(503, "UNAVAILABLE", "down");

const hat = (over: Partial<OfferItem> = {}) =>
	key({ defIndex: "378", market_hash_name: "Team Captain", ...over });

const asItems = (items: OfferItem[]): PayoutItem[] =>
	items.map((i) => ({ assetId: i.assetid, name: i.market_hash_name ?? "" }));

function setup(enabled = true) {
	const backend = new FakePayoutBackend();
	const steam = new FakePayoutSteam();
	const alerts: string[] = [];
	const clock = { now: Date.now(), offers: 0 };
	backend.now = () => clock.now;
	steam.now = () => clock.now;
	const start = (on = enabled) =>
		new PayoutSender({
			alert: (event) => alerts.push(event),
			backend,
			enabled: on,
			logger: captureLogger().logger,
			now: () => clock.now,
			onOffer: () => {
				clock.offers += 1;
			},
			retryBaseMs: 1,
			sleep: () => Promise.resolve(),
			steam,
		});
	/** An order for these items, which the bot has. */
	const order = (items: OfferItem[], over: { steamId?: string } = {}) => {
		steam.other.push(...items);
		return backend.add({ items: asItems(items), refined: 0, ...over });
	};
	const only = () => {
		const [offer] = steam.offers.values();
		if (!offer) {
			throw new Error("nothing was sent");
		}
		return offer;
	};
	return { alerts, backend, clock, only, order, sender: start(), start, steam };
}

const ids = (items: OfferItem[]) => items.map((i) => i.assetid);

describe("an order for items", () => {
	test("sends exactly those assets, never a look-alike", async () => {
		const { alerts, backend, clock, only, order, sender, steam } = setup();
		steam.other = [hat(), hat()]; // same item, other assets, listed first
		const chosen = [hat(), key(), hat()];
		const row = order(chosen);
		await sender.tick();
		expect(ids(only().itemsToGive).sort()).toEqual(ids(chosen).sort());
		expect(only()).toMatchObject({
			itemsToReceive: 0,
			message: row.message,
			partner: PARTNER,
		});
		expect(row).toMatchObject({ state: "sent", tradeOfferId: only().id });
		expect(backend.sentAssets.get(row.orderId)).toEqual(ids(chosen));
		expect(alerts).toEqual(["payout.needs_confirmation"]);
		expect(clock.offers).toBe(1);
		expect(await sender.owns(only().id)).toBe(true);
		only().state = OfferState.Accepted;
		await sender.tick();
		expect(row.state).toBe("done");
	});

	test("metal the player chose is sent as chosen, also when it is reserved", async () => {
		const { backend, only, sender, steam } = setup();
		const chosen = steam.metal.slice(4, 6);
		backend.reserved = { claim: ids(chosen), open: ids(chosen) };
		backend.add({ items: asItems(chosen), refined: 0 });
		await sender.tick();
		expect(ids(only().itemsToGive)).toEqual(ids(chosen));
	});

	test("one item missing or with another name: nothing is sent, not even the rest", async () => {
		const gone = {
			missing: (s: FakePayoutSteam, item: OfferItem) => {
				s.other = s.other.filter((i) => i !== item);
			},
			renamed: (_: FakePayoutSteam, item: OfferItem) => {
				item.market_hash_name = "Festive Team Captain";
			},
			unnamed: (_: FakePayoutSteam, item: OfferItem) => {
				item.market_hash_name = undefined as never;
			},
		};
		for (const change of Object.values(gone)) {
			const { alerts, backend, clock, order, sender, steam } = setup();
			const item = hat();
			const row = order([key(), item]);
			change(steam, item);
			// biome-ignore lint/performance/noAwaitInLoops: one case after the other
			await sender.tick();
			expect(row).toMatchObject({ reason: "ITEMS_GONE", state: "review" });
			expect(steam.sends).toBe(0);
			expect(clock.offers).toBe(0);
			expect(backend.calls).not.toContain("ready");
			expect(alerts).toEqual(["payout.released"]);
		}
	});

	test("an item gone in an earlier offer for the same order is found as that offer", async () => {
		const { order, sender, steam } = setup();
		const item = hat();
		const row = order([item]);
		steam.other = [];
		steam.offers.set("8000000001", {
			createdAt: Date.now() - MINUTE,
			id: "8000000001",
			itemsToGive: [item],
			itemsToReceive: 0,
			message: row.message,
			partner: PARTNER,
			state: OfferState.Accepted,
		});
		await sender.tick();
		expect(row).toMatchObject({
			offerIds: ["8000000001"],
			reason: "OFFER_EXISTS",
			state: "review",
		});
		expect(steam.sends).toBe(0);
	});

	test("the player's trade hold comes before a missing item", async () => {
		const { order, sender, steam } = setup();
		const row = order([hat()]);
		steam.other = [];
		steam.escrow = { me: 0, them: 15 };
		await sender.tick();
		expect(row).toMatchObject({ reason: "ESCROW", state: "returned" });
	});

	test("an order that says two things, or nothing, is never guessed", async () => {
		const item = hat();
		const items = asItems([item]);
		const many = Array.from({ length: 51 }, () => hat());
		for (const over of [
			{ items, refined: 2 },
			{ items: [...items, ...items], refined: 0 },
			{ items: asItems(many), refined: 0 },
			{ items: [], refined: 0 },
			{ refined: 0 },
		]) {
			const { backend, sender, steam } = setup();
			steam.other = [item, ...many];
			const row = backend.add(over);
			// biome-ignore lint/performance/noAwaitInLoops: one case after the other
			await sender.tick();
			expect(row).toMatchObject({ reason: "NOT_PREPARED", state: "review" });
			expect(steam.sends).toBe(0);
		}
	});

	test("switched off: nothing is claimed, nothing is sent", async () => {
		const { backend, order, sender, steam } = setup(false);
		const row = order([hat()]);
		await sender.tick();
		expect(row.state).toBe("approved");
		expect(backend.calls).not.toContain("claim");
		expect(steam.sends).toBe(0);
	});
});

describe("a restart in the middle of a send", () => {
	test("the offer is found by its text and items, and not sent again", async () => {
		const { alerts, backend, only, order, sender, start, steam } = setup();
		const chosen = [hat(), key()];
		const row = order(chosen);
		steam.sendMode = "lost";
		await sender.tick();
		expect(row.state).toBe("sending");
		expect(alerts).toEqual(["payout.send_unclear"]);
		// Steam lists the items in its own order.
		only().itemsToGive.reverse();
		const next = start();
		expect(await next.owns(only().id)).toBe(true);
		await next.tick();
		expect(row).toMatchObject({ state: "sent", tradeOfferId: only().id });
		expect(backend.sentAssets.get(row.orderId)).toEqual(ids(chosen));
		await next.tick();
		expect(steam.sends).toBe(1);
	});

	test("no offer exists: staff after ten minutes, no second try", async () => {
		const { clock, order, sender, start, steam } = setup();
		const row = order([hat()]);
		steam.sendMode = "failed";
		await sender.tick();
		const next = start();
		await next.tick();
		expect(row.state).toBe("sending");
		clock.now += 11 * MINUTE;
		await next.tick();
		expect(row).toMatchObject({ reason: "SEND_UNCLEAR", state: "review" });
		expect(steam.sends).toBe(1);
	});

	test("an offer with a look-alike, one item less or one more is not the bot's", async () => {
		const chosen = [hat(), hat()];
		const [first, second] = chosen as [OfferItem, OfferItem];
		for (const given of [
			[first, hat()],
			[first],
			[first, second, key()],
			[first, { ...second, appid: 730 }],
			[first, first],
		]) {
			const { alerts, only, order, sender, start, steam } = setup();
			const row = order(chosen);
			steam.sendMode = "lost";
			// biome-ignore lint/performance/noAwaitInLoops: one case after the other
			await sender.tick();
			only().itemsToGive = given;
			const next = start();
			expect(await next.owns(only().id)).toBe(false);
			await next.tick();
			expect(row).toMatchObject({ reason: "OFFER_MISMATCH", state: "review" });
			expect(only().state).toBe(OfferState.Canceled);
			expect(alerts).toContain("payout.offer_mismatch");
		}
	});

	test("a refused offer is still known as the bot's own after a restart", async () => {
		const { backend, only, order, sender, start, steam } = setup();
		order([hat(), key()]);
		backend.sentRefusal = new BackendError(409, "PAYOUT_NOT_SENDING", "no");
		steam.cancelError = new Error("Steam said no");
		await sender.tick();
		steam.cancelError = null;
		const next = start(false);
		expect(await next.cancelling(only().id)).toBe(true);
		await next.tick();
		expect(only().state).toBe(OfferState.Canceled);
	});

	test("an intruder's offer of other items is not taken for a leftover", async () => {
		const { only, order, sender, start } = setup();
		const row = order([hat()]);
		await sender.tick();
		only().itemsToGive = [hat()];
		row.tradeOfferId = null;
		row.state = "review";
		row.offerIds = [only().id];
		expect(await start().cancelling(only().id)).toBe(false);
	});
});

describe("metal held for another order", () => {
	test("is skipped, whichever answer lists it", async () => {
		const { backend, only, sender, steam } = setup();
		const all = ids(steam.metal);
		backend.reserved = {
			claim: all.slice(2, 4),
			open: all.slice(0, 2),
		};
		const row = backend.add({ refined: 3 });
		await sender.tick();
		expect(row.state).toBe("sent");
		expect(ids(only().itemsToGive)).toEqual(all.slice(4, 7));
	});

	test("reserved between the two answers and none left: staff, nothing sent", async () => {
		const { backend, sender, steam } = setup();
		steam.metal = metals(3);
		backend.reserved.claim = ids(steam.metal).slice(0, 1);
		const row = backend.add({ refined: 3, steamId: OTHER });
		await sender.tick();
		expect(row).toMatchObject({ reason: "NO_METAL", state: "review" });
		expect(steam.sends).toBe(0);
	});
});

describe("what the bot asks the server", () => {
	const SECRET = "hmac_0123456789abcdef0123456789abcdef";
	function client(answer: unknown, status = 200) {
		const seen: { body: string; init: RequestInit; url: URL }[] = [];
		const backend = new BackendClient({
			baseUrl: "https://titan.example.com",
			fetch: ((url: string, init: RequestInit) => {
				seen.push({ body: String(init.body ?? ""), init, url: new URL(url) });
				return Promise.resolve(Response.json(answer, { status }));
			}) as unknown as typeof fetch,
			hmacSecret: SECRET,
			token: "tok_0123456789abcdef0123456789abcdef",
		});
		return { backend, seen };
	}

	test("open, leftovers and claim say that this bot knows items, and are signed so", async () => {
		const { backend, seen } = client({
			offers: [],
			payout: null,
			payouts: [],
			reservedAssetIds: ["7"],
		});
		expect(await backend.openPayouts()).toEqual({
			payouts: [],
			reservedAssetIds: ["7"],
		});
		await backend.leftoverOffers();
		expect(await backend.claimPayout()).toEqual({
			payout: null,
			reservedAssetIds: ["7"],
		});
		await backend.reportStock([{ assetId: "1", name: "Refined Metal" }]);
		const prefix = "/api/tradebot/bot";
		expect(
			seen.map((r) => [r.init.method, r.url.pathname + r.url.search, r.body])
		).toEqual([
			["GET", `${prefix}/payouts/open?items=1`, ""],
			["GET", `${prefix}/payouts/leftovers?items=1`, ""],
			["POST", `${prefix}/payouts/claim`, '{"items":true}'],
			[
				"POST",
				`${prefix}/stock`,
				'{"items":[{"assetId":"1","name":"Refined Metal"}]}',
			],
		]);
		for (const { body, init, url } of seen) {
			const headers = new Headers(init.headers);
			expect(headers.get("x-bot-signature")).toBe(
				signCanonical(
					SECRET,
					canonicalRequest({
						body,
						method: init.method ?? "",
						nonce: headers.get("x-bot-nonce") ?? "",
						path: url.pathname + url.search,
						timestamp: headers.get("x-bot-timestamp") ?? "",
					})
				)
			);
		}
	});

	test("a server from before items: nothing is reserved", async () => {
		const { backend } = client({ payout: null, payouts: [] });
		expect((await backend.openPayouts()).reservedAssetIds).toEqual([]);
		expect((await backend.claimPayout()).reservedAssetIds).toEqual([]);
	});

	test("the server is down before the claim: no item leaves", async () => {
		const { backend, order, sender, steam } = setup();
		order([hat()]);
		backend.outage = DOWN;
		await sender.tick();
		expect(steam.sends).toBe(0);
	});
});
