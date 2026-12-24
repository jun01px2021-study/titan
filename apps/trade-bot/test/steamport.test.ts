// SteamBot's SteamPort methods against a fake TradeOfferManager / TradeOffer:
// the last-line accept guard, the exchange check (nothing given, received
// asset ids remapped to new_assetid), cancelSentOffer, the call timeout and the
// one place that can create an offer (withdrawals, off by default).
import { afterEach, describe, expect, jest, test } from "bun:test";
import { EventEmitter } from "node:events";

import { sleep } from "../src/backoff";
import { loadConfig } from "../src/config";
import { SteamBot, type SteamFactories } from "../src/steam";
import { freeRefined } from "../src/steam-payouts";
import { OfferState } from "../src/validator";
import { captureLogger } from "./fixtures";

const KEY = {
	amount: 1,
	app_data: { def_index: "5021", quality: "6" },
	appid: 440,
	assetid: "111",
	contextid: "2",
	market_hash_name: "Mann Co. Supply Crate Key",
	marketable: true,
	tradable: true,
};

interface FakeOffer {
	accept: ReturnType<typeof jest.fn>;
	cancel: ReturnType<typeof jest.fn>;
	getExchangeDetails: ReturnType<typeof jest.fn>;
	id: string;
	isOurOffer: boolean;
	itemsToGive: unknown[];
	itemsToReceive: unknown[];
	tradeID?: string | null;
}

const METAL = {
	...KEY,
	app_data: { def_index: "5002", quality: "6" },
	market_hash_name: "Refined Metal",
	marketable: false,
};

/** What manager.createOffer hands out: an empty offer that takes items. */
function newOffer(partner: string, inventory: { assetid: string }[]) {
	const itemsToGive: unknown[] = [];
	return {
		addMyItems: jest.fn((items: { assetid: string }[]) => {
			const found = items.filter((i) =>
				inventory.some((own) => own.assetid === i.assetid)
			);
			itemsToGive.push(...found);
			return found.length;
		}),
		id: null as string | null,
		itemsToGive,
		itemsToReceive: [],
		partner,
		send: jest.fn(function send(
			this: { id: string | null },
			cb: (e: null, s: string) => void
		) {
			this.id = "5001";
			cb(null, "pending");
		}),
		setMessage: jest.fn(),
	};
}

function fakeOffer(overrides: Partial<FakeOffer> = {}): FakeOffer {
	return {
		accept: jest.fn((_auto: boolean, cb: (e: null, s: string) => void) =>
			cb(null, "accepted")
		),
		cancel: jest.fn((cb: (e: null) => void) => cb(null)),
		getExchangeDetails: jest.fn(),
		id: "9001",
		isOurOffer: false,
		itemsToGive: [],
		itemsToReceive: [KEY],
		tradeID: "4242",
		...overrides,
	};
}

/** Steam's answer to a second backpack read while one is running. */
const duplicate = () =>
	Object.assign(
		new Error(
			"The request is a duplicate and the action has already occurred in the past, ignored this time"
		),
		{ eresult: "29" }
	);

class FakeManager extends EventEmitter {
	pollInterval = 30_000;
	offers = new Map<string, FakeOffer>();
	/** Offer ids whose getOffer never calls back (hung Steam call). */
	readonly hung = new Set<string>();
	readonly created: ReturnType<typeof newOffer>[] = [];
	inventory = [
		{ ...METAL, assetid: "1" },
		{ ...METAL, assetid: "2" },
		{ ...METAL, assetid: "3" },
		{ ...KEY, assetid: "4" },
	];
	sent: unknown[] = [];
	/** Backpack reads: started, and running now. */
	reads = 0;
	running = 0;
	/** Reads take a moment, and a second one meanwhile is refused. */
	slowReads = false;
	createOffer(partner: string) {
		const offer = newOffer(partner, this.inventory);
		this.created.push(offer);
		return offer;
	}
	getInventoryContents(
		_appid: number,
		_contextid: number,
		_tradableOnly: boolean,
		cb: (err: Error | null, items: unknown[]) => void
	) {
		this.reads += 1;
		if (this.running > 0) {
			cb(duplicate(), []);
			return;
		}
		if (!this.slowReads) {
			cb(null, this.inventory);
			return;
		}
		this.running += 1;
		const items = [...this.inventory];
		setTimeout(() => {
			this.running -= 1;
			cb(null, items);
		}, 5);
	}
	getOffers(
		_filter: number,
		_since: Date,
		cb: (err: null, sent: unknown[], received: unknown[]) => void
	) {
		cb(null, this.sent, []);
	}
	getOffer(id: string, cb: (err: Error | null, offer?: FakeOffer) => void) {
		if (this.hung.has(id)) {
			return;
		}
		const offer = this.offers.get(id);
		if (offer) {
			cb(null, offer);
		} else {
			cb(new Error("NoMatch"));
		}
	}
	setCookies(_c: string[], cb: (err: Error | null) => void) {
		cb(null);
	}
	shutdown() {
		// no-op
	}
}

function makeBot(env: Record<string, string> = {}) {
	const { config } = loadConfig({
		BACKEND_URL: "https://hype.example.com",
		BOT_API_TOKEN: "tok_0123456789abcdef0123456789abcdef",
		BOT_HMAC_SECRET: "hmac_0123456789abcdef0123456789abcdef",
		BOT_STEAM_ID: "76561198000000001",
		DATA_DIR: "none",
		STEAM_ACCOUNT_NAME: "hypebot",
		...env,
	});
	const manager = new FakeManager();
	const factories: SteamFactories = {
		client: () => new EventEmitter() as never,
		community: () => new EventEmitter() as never,
		manager: () => manager as never,
		totp: () => "ABCDE",
	};
	const bot = new SteamBot({
		config,
		factories,
		handlers: {
			onFatal: () => undefined,
			onNewOffer: () => undefined,
			onPollOffers: () => undefined,
			onReady: () => undefined,
			onSecret: () => undefined,
			onSecurityEvent: () => undefined,
		},
		logger: captureLogger().logger,
		tokens: {
			clear: () => undefined,
			read: () => null,
			write: () => undefined,
		},
	});
	return { bot, manager };
}

afterEach(() => {
	jest.useRealTimers();
});

describe("accept()", () => {
	test("accepts a pure receive offer", async () => {
		const { bot, manager } = makeBot();
		const offer = fakeOffer();
		manager.offers.set(offer.id, offer);
		expect(await bot.accept(offer.id)).toBe("accepted");
		expect(offer.accept).toHaveBeenCalledTimes(1);
	});

	test("refuses an offer that gives items or was sent by the bot (offer.accept never called)", async () => {
		const { bot, manager } = makeBot();
		const gives = fakeOffer({ id: "1", itemsToGive: [KEY] });
		const ours = fakeOffer({ id: "2", isOurOffer: true });
		manager.offers.set("1", gives);
		manager.offers.set("2", ours);
		await expect(bot.accept("1")).rejects.toThrow(
			"refusing to accept an offer that gives items"
		);
		await expect(bot.accept("2")).rejects.toThrow("refusing to accept");
		expect(gives.accept).not.toHaveBeenCalled();
		expect(ours.accept).not.toHaveBeenCalled();
	});
});

describe("getExchange()", () => {
	const details =
		(status: number, received: unknown[], given: unknown[]) =>
		(_failed: boolean, cb: (...a: unknown[]) => void) =>
			cb(null, status, new Date(), received, given);

	test("maps received items to their new asset ids", async () => {
		const { bot, manager } = makeBot();
		const offer = fakeOffer();
		offer.getExchangeDetails.mockImplementation(
			details(
				3,
				[
					{ ...KEY, new_assetid: "999" },
					{ ...KEY, assetid: "112" },
				],
				[]
			)
		);
		manager.offers.set(offer.id, offer);
		const exchange = await bot.getExchange(offer.id);
		expect(exchange.status).toBe(3);
		expect(exchange.tradeId).toBe("4242");
		expect(exchange.received.map((i) => i.assetid)).toEqual(["999", "112"]);
	});

	test("rejects when the exchange shows items given by the bot", async () => {
		const { bot, manager } = makeBot();
		const offer = fakeOffer();
		offer.getExchangeDetails.mockImplementation(details(3, [KEY], [KEY]));
		manager.offers.set(offer.id, offer);
		await expect(bot.getExchange(offer.id)).rejects.toThrow(
			"exchange shows items given by the bot"
		);
	});

	test("rejects an offer without a trade id yet (no exchange lookup)", async () => {
		const { bot, manager } = makeBot();
		const offer = fakeOffer({ tradeID: null });
		manager.offers.set(offer.id, offer);
		await expect(bot.getExchange(offer.id)).rejects.toThrow("no trade id yet");
		expect(offer.getExchangeDetails).not.toHaveBeenCalled();
	});
});

describe("cancelSentOffer()", () => {
	test("cancels only offers sent by the bot", async () => {
		const { bot, manager } = makeBot();
		const ours = fakeOffer({ id: "1", isOurOffer: true });
		const theirs = fakeOffer({ id: "2" });
		manager.offers.set("1", ours);
		manager.offers.set("2", theirs);
		await bot.cancelSentOffer("1");
		await bot.cancelSentOffer("2");
		expect(ours.cancel).toHaveBeenCalledTimes(1);
		expect(theirs.cancel).not.toHaveBeenCalled();
	});
});

describe("Steam call timeout", () => {
	test("a getOffer callback that never fires rejects after 30 s", async () => {
		jest.useFakeTimers();
		const { bot, manager } = makeBot();
		manager.hung.add("1");
		const pending = bot.getOffer("1");
		let settled = false;
		pending
			.catch(() => undefined)
			.finally(() => {
				settled = true;
			});
		jest.advanceTimersByTime(29_000);
		await Promise.resolve();
		expect(settled).toBe(false);
		jest.advanceTimersByTime(1500);
		await expect(pending).rejects.toThrow("getOffer timed out");
	});
});

describe("sending items", () => {
	const withdrawal = {
		assetIds: ["1", "2"],
		message: "titan.tf withdrawal 1",
		steamId: "76561198012345678",
		token: "tok_1234",
	};

	test("off with no env value set: no offer is ever created", async () => {
		const { bot, manager } = makeBot();
		await expect(bot.payouts.sendItems(withdrawal)).rejects.toThrow(
			"sending items is switched off"
		);
		expect(manager.created).toHaveLength(0);
	});

	test("on: one offer with exactly the chosen metal, asking for nothing", async () => {
		const { bot, manager } = makeBot({ PAYOUTS_ENABLED: "true" });
		expect(await bot.payouts.sendItems(withdrawal)).toEqual({
			offerId: "5001",
			status: "pending",
		});
		expect(manager.created).toHaveLength(1);
		const [offer] = manager.created;
		expect(offer?.partner).toBe(withdrawal.steamId);
		expect(offer?.setMessage).toHaveBeenCalledWith(withdrawal.message);
		expect(offer?.send).toHaveBeenCalledTimes(1);
	});

	test("a changed offer is told, whoever sent it", () => {
		const { bot, manager } = makeBot();
		let changes = 0;
		bot.payouts.onOfferChange(() => {
			changes += 1;
		});
		manager.emit("sentOfferChanged", fakeOffer({ isOurOffer: true }));
		manager.emit("receivedOfferChanged", fakeOffer());
		expect(changes).toBe(2);
	});

	test("an item that is gone, or no item at all, is never sent", async () => {
		const { bot, manager } = makeBot({ PAYOUTS_ENABLED: "true" });
		for (const assetIds of [["1", "99"], []]) {
			// biome-ignore lint/performance/noAwaitInLoops: one case after the other
			await expect(
				bot.payouts.sendItems({ ...withdrawal, assetIds })
			).rejects.toThrow("exactly the chosen items");
		}
		for (const offer of manager.created) {
			expect(offer.send).not.toHaveBeenCalled();
		}
	});

	test("an item in an open offer is not free; only metal that is not reserved pays metal", async () => {
		const { bot, manager } = makeBot();
		manager.sent = [
			{
				itemsToGive: [{ ...METAL, assetid: "2" }],
				state: OfferState.CreatedNeedsConfirmation,
			},
			{
				itemsToGive: [{ ...METAL, assetid: "3" }],
				state: OfferState.Declined,
			},
		];
		manager.inventory.push({ ...KEY, assetid: "5", tradable: false });
		const free = await bot.payouts.freeItems();
		expect(free.map((i) => i.assetid)).toEqual(["1", "3", "4"]);
		expect(freeRefined(free, [])).toEqual(["1", "3"]);
		expect(freeRefined(free, ["3", "4", "77"])).toEqual(["1"]);
	});
});

describe("the bot's backpack", () => {
	test("key count, credit check and free items at once never read it twice at a time", async () => {
		const { bot, manager } = makeBot();
		manager.slowReads = true;
		const [keys, held, free] = await Promise.all([
			bot.countKeys(),
			bot.hasAssets(["1", "4"]),
			bot.payouts.freeItems(),
		]);
		expect(keys).toBe(1);
		expect(held).toBe(true);
		expect(free).toHaveLength(4);
		expect(manager.reads).toBe(1);
	});

	test("an offer made during the read keeps its items out of the free ones", async () => {
		const { bot, manager } = makeBot();
		manager.slowReads = true;
		const free = bot.payouts.freeItems();
		await sleep(1);
		manager.sent = [
			{
				itemsToGive: [{ ...METAL, assetid: "2" }],
				state: OfferState.Active,
			},
		];
		expect((await free).map((i) => i.assetid)).toEqual(["1", "3", "4"]);
	});

	test("a credit check during the key count sees the items that just came in", async () => {
		const { bot, manager } = makeBot();
		manager.slowReads = true;
		const count = bot.countKeys();
		await sleep(1);
		manager.inventory.push({ ...KEY, assetid: "5" });
		expect(await bot.hasAssets(["5"])).toBe(true);
		expect(await count).toBe(1);
		expect(manager.reads).toBe(2);
	});
});
