// The Steam side of the offers for orders, against a fake
// TradeOfferManager: what goes into an offer, and what is never sent.
import { describe, expect, jest, test } from "bun:test";

import {
	type AskingManager,
	type AskingOffer,
	PrivateBackpackError,
	SteamOrderOffers,
} from "../src/steam-order-offers";
import { OfferState } from "../src/validator";
import { PARTNER } from "./fixtures";

const KEY = {
	amount: 1,
	app_data: { def_index: "5021", quality: "6" },
	appid: 440,
	contextid: "2",
	market_hash_name: "Mann Co. Supply Crate Key",
	marketable: true,
	tradable: true,
};
const pack = ["11", "12", "13"].map((assetid) => ({ ...KEY, assetid }));

function newOffer(over: Partial<AskingOffer> = {}) {
	const offer: AskingOffer = {
		addTheirItems: (items) => {
			const found = pack.filter((own) =>
				items.some((i) => i.assetid === own.assetid)
			);
			offer.itemsToReceive.push(...(found as never[]));
			return found.length;
		},
		cancel: jest.fn((cb: (err: null) => void) => cb(null)),
		getPartnerInventoryContents: (_app, _context, cb) =>
			cb(null, pack as never[]),
		getUserDetails: (cb) => cb(null, { escrowDays: 0 }, { escrowDays: 15 }),
		id: null,
		isOurOffer: true,
		itemsToGive: [],
		itemsToReceive: [],
		message: "",
		partner: { getSteamID64: () => PARTNER },
		send: jest.fn((cb: (err: null, status: string) => void) => {
			offer.id = "7001";
			cb(null, "sent");
		}),
		setMessage: (message) => {
			offer.message = message;
		},
		state: OfferState.Active,
		...over,
	};
	return offer;
}

function setup(
	over: Partial<AskingOffer> = {},
	enabled = true,
	stopped = false
) {
	const created: AskingOffer[] = [];
	const known = new Map<string, AskingOffer>();
	const manager: AskingManager = {
		createOffer: jest.fn(() => {
			const offer = newOffer(over);
			created.push(offer);
			return offer;
		}),
		getOffer: (id, cb) => {
			const offer = known.get(id);
			if (offer) {
				cb(null, offer);
			} else {
				(cb as (e: Error) => void)(new Error("NoMatch"));
			}
		},
		getOffers: (_filter, _since, cb) => cb(null, [...known.values()], []),
	};
	const port = new SteamOrderOffers({
		enabled,
		isStopped: () => stopped,
		manager,
	});
	return { created, known, manager, port };
}

const ask = {
	assetIds: ["11", "13"],
	message: "titan.tf order TITAN-K7Q2-M9XA",
	steamId: PARTNER,
	token: "tok_1234",
};

describe("askForItems()", () => {
	test("one offer with exactly the chosen items of the player, and none of ours", async () => {
		const { created, manager, port } = setup();
		expect(await port.askForItems(ask)).toEqual({
			offerId: "7001",
			status: "sent",
		});
		expect(manager.createOffer).toHaveBeenCalledWith(PARTNER, ask.token);
		expect(created).toHaveLength(1);
		const [offer] = created;
		expect(offer?.itemsToGive).toEqual([]);
		expect(offer?.itemsToReceive.map((i) => String(i.assetid))).toEqual(
			ask.assetIds
		);
		expect(offer?.message).toBe(ask.message);
	});

	test("switched off or stopping: no offer is even created", async () => {
		for (const { created, port } of [setup({}, false), setup({}, true, true)]) {
			// biome-ignore lint/performance/noAwaitInLoops: one case after the other
			await expect(port.askForItems(ask)).rejects.toThrow();
			expect(created).toHaveLength(0);
		}
	});

	test.each<[string, Partial<AskingOffer>, string[]]>([
		["an item is missing", {}, ["11", "99"]],
		["nothing is asked for", {}, []],
		["the same item is named twice", {}, ["11", "11"]],
		["an item of ours is in it", { itemsToGive: pack as never[] }, ["11"]],
		[
			"it goes to someone else",
			{ partner: { getSteamID64: () => "76561198000000009" } },
			["11"],
		],
	])("not sent when %s", async (_, over, assetIds) => {
		const { created, port } = setup(over);
		await expect(port.askForItems({ ...ask, assetIds })).rejects.toThrow(
			"exactly the chosen items"
		);
		expect(created[0]?.send).not.toHaveBeenCalled();
	});
});

describe("reading and cancelling", () => {
	test("only offers the bot sent; both sides are kept", async () => {
		const { known, port } = setup();
		const mine = newOffer({
			id: "1",
			itemsToGive: pack.slice(0, 1) as never[],
		});
		const theirs = newOffer({ id: "2", isOurOffer: false });
		known.set("1", mine);
		known.set("2", theirs);
		expect(await port.sentOffer("1")).toMatchObject({
			id: "1",
			itemsToGive: [{ assetid: "11" }],
			partner: PARTNER,
		});
		await port.cancelSentOffer("1");
		expect(mine.cancel).toHaveBeenCalledTimes(1);
		await expect(port.sentOffer("2")).rejects.toThrow("not sent by the bot");
		await expect(port.cancelSentOffer("2")).rejects.toThrow();
		expect(theirs.cancel).not.toHaveBeenCalled();
	});

	test("the hold on both sides, and a private backpack as its own error", async () => {
		const { port } = setup();
		expect(await port.holdDays(ask)).toEqual({ me: 0, them: 15 });
		expect(await port.playerItems(ask)).toHaveLength(3);
		const closed = setup({
			getPartnerInventoryContents: (_app, _context, cb) =>
				(cb as (e: Error) => void)(new Error("This profile is private.")),
		});
		await expect(closed.port.playerItems(ask)).rejects.toBeInstanceOf(
			PrivateBackpackError
		);
		const down = setup({
			getPartnerInventoryContents: (_app, _context, cb) =>
				(cb as (e: Error) => void)(new Error("HTTP error 502")),
		});
		await expect(down.port.playerItems(ask)).rejects.toThrow("502");
	});
});
