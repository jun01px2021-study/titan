// The 3-day hold (#483): each reason at the exact 72 hours, each path that
// takes a copy from its owner, and what a hold never stops.
// Requires the local replica set: bun test apps/server/src/services/market
import { describe, expect, test } from "bun:test";
import type { ItemHoldReason } from "@hype/contracts/item-hold";
import {
	AccountModel,
	InventoryItemModel,
	mongoose,
	TradeOfferModel,
	UserModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { holdItems } from "../inventory/holds";
import { wrapInParcel } from "../inventory/item-gateway-parcel";
import { sellToBuyOrder } from "./buy-order-fill";
import { placeBuyOrder } from "./buy-orders";
import type { Actor } from "./common";
import {
	assertCopiesMayLeave,
	copyHold,
	HELD_BY_OWNER,
	loadOwnerHold,
} from "./item-hold";
import { tradeForListing } from "./listing-trade";
import { buyListing, createListing, removeListing } from "./listings";
import {
	giveItem,
	giveStakeItems,
	makeItem,
	makeTrader,
	offerInput,
	setupMarketDatabase,
} from "./market.fixtures";
import { createMysterybox } from "./mysteryboxes";
import { getOrCreateSecret, tradeInventory } from "./trade-partner";
import { createPost } from "./trade-post-write";
import { acceptOffer, sendOffer } from "./trades";

setupMarketDatabase();

const HOUR = 3_600_000;
const HOLD = 72 * HOUR;
const hoursAgo = (hours: number) => new Date(Date.now() - hours * HOUR);
const plus = (date: Date, ms: number) => new Date(date.getTime() + ms);

/** Start a hold of each kind at `start` (again: move its start). */
const HOLDS: Record<
	ItemHoldReason,
	(who: Actor, copyId: string, start: Date) => PromiseLike<unknown>
> = {
	account: (who, _copyId, start) =>
		UserModel.updateOne(
			{ _id: who.userId },
			{
				$set: {
					createdAt: start,
					email: `${who.steamId}@steam.invalid`,
					name: who.name,
				},
			},
			{ upsert: true }
		),
	bought: (_who, copyId, start) =>
		InventoryItemModel.updateOne(
			{ _id: copyId },
			{ $set: { heldUntil: plus(start, HOLD) } }
		),
	steam: (who, _copyId, start) =>
		AccountModel.updateOne(
			{ providerId: "steam", userId: who.userId },
			{ $set: { accountId: String(who.steamId), createdAt: start } },
			{ upsert: true }
		),
};

const SAYS: Record<ItemHoldReason, string> = {
	account: "items of a new account cannot be",
	bought: "an item bought with real money or new gems cannot be",
	steam: "for 3 days after a Steam account is linked",
};

const ownerOf = async (copyId: string) =>
	String((await InventoryItemModel.findById(copyId).lean())?.userId);

/** Alice with one copy of an item. */
async function aliceWithCopy() {
	const alice = await makeTrader("alice", { credits: 5000 });
	const item = await makeItem(1000);
	const [copyId = ""] = await giveStakeItems(alice, item._id, 1);
	return { alice, copyId, itemId: String(item._id) };
}

type Move = () => Promise<unknown>;

/** Every path, made ready: the returned call takes Alice's copy. */
const PATHS: Record<
	string,
	(alice: Actor, copyId: string, itemId: string) => Move | Promise<Move>
> = {
	"a buy order": async (alice, copyId, itemId) => {
		const bob = await makeTrader("bob", { credits: 5000 });
		await placeBuyOrder(bob, { itemId, priceCents: 500, quantity: 1 });
		return () => sellToBuyOrder(alice, copyId, 500);
	},
	"a game stake": (alice, copyId) => () =>
		withTransaction((session) =>
			holdItems(
				alice.userId,
				[copyId],
				{ refId: new mongoose.Types.ObjectId(), refType: "Coinflip" },
				session
			)
		),
	"a gift parcel": (alice, copyId) => () =>
		withTransaction((session) =>
			wrapInParcel(
				alice.userId,
				[copyId],
				{ id: new mongoose.Types.ObjectId(), type: "SecretSantaParcel" },
				session
			)
		),
	"a listing": (alice, copyId) => () => createListing(alice, copyId, 900),
	"a listing for items": async (alice, copyId, itemId) => {
		const bob = await makeTrader("bob");
		const hat = await makeItem(700, "Wanted Hat");
		const copy = await giveItem(bob, hat._id);
		const listing = await createListing(bob, copy._id, 0, [
			{ itemId, quantity: 1 },
		]);
		return () => tradeForListing(alice, listing.id, [copyId]);
	},
	"a mystery box": (alice, copyId) => () =>
		createMysterybox(alice, {
			itemIds: [copyId],
			message: "",
			name: "Box",
			priceCents: 700,
		}),
	"a trade offer": async (alice, copyId) => {
		const bob = await makeTrader("bob");
		const secret = await getOrCreateSecret(bob.userId);
		return () =>
			sendOffer(alice, offerInput(bob, secret, { myItems: [copyId] }));
	},
	"a trade post": (alice, copyId) => () =>
		createPost(alice, {
			allowOffers: true,
			hasCredits: 0,
			hasGems: 0,
			hasItems: [copyId],
			notes: "",
			wants: [{ kind: "offers" }],
		}),
};

for (const [path, ready] of Object.entries(PATHS)) {
	describe(`${path} and a hold`, () => {
		for (const reason of ["account", "steam", "bought"] as const) {
			test(`refused (${reason}) with the reason, free after 72 hours`, async () => {
				const { alice, copyId, itemId } = await aliceWithCopy();
				const move = await ready(alice, copyId, itemId);
				await HOLDS[reason](alice, copyId, hoursAgo(71));
				await expect(move()).rejects.toMatchObject({
					code: "ITEM_ON_HOLD",
					message: expect.stringContaining(SAYS[reason]),
					status: 409,
				});
				expect(await ownerOf(copyId)).toBe(String(alice.userId));
				await HOLDS[reason](alice, copyId, hoursAgo(72));
				await move();
			});
		}
	});
}

describe("the 72 hours", () => {
	const start = new Date("2026-12-21T18:00:00.000Z");
	const end = plus(start, HOLD);

	for (const reason of ["account", "steam"] as const) {
		test(`${reason}: on hold until the last millisecond`, async () => {
			const { alice, copyId } = await aliceWithCopy();
			await HOLDS[reason](alice, copyId, start);
			const hold = await loadOwnerHold(alice.userId, null, plus(end, -1));
			expect(hold).toMatchObject({ reason, until: end.toISOString() });
			expect(hold?.text).toContain("On hold until 24 Dec 2026, 18:00 UTC: ");
			expect(hold?.text).toContain(SAYS[reason]);
			expect(await loadOwnerHold(alice.userId, null, end)).toBeNull();
		});
	}

	test("bought: on hold until the last millisecond", () => {
		const copy = { heldUntil: end };
		expect(copyHold(null, copy, plus(end, -1))).toMatchObject({
			reason: "bought",
			until: end.toISOString(),
		});
		expect(copyHold(null, copy, end)).toBeNull();
		expect(copyHold(null, {}, start)).toBeNull();
	});

	test("the check of a move ends at the same moment", async () => {
		const { alice, copyId } = await aliceWithCopy();
		await HOLDS.account(alice, copyId, start);
		const row = await InventoryItemModel.findById(copyId).orFail().lean();
		const check = (now: Date) =>
			assertCopiesMayLeave(
				[row],
				{ actorId: alice.userId, move: "trade", ownerId: alice.userId },
				undefined,
				now
			);
		await expect(check(plus(end, -1))).rejects.toMatchObject({
			code: "ITEM_ON_HOLD",
		});
		await check(end);
	});

	test("the shown minute is never too early", () => {
		const hold = copyHold(null, { heldUntil: plus(end, 1) }, start);
		expect(hold?.text).toContain("18:01 UTC");
	});

	test("the reason that ends last is shown", async () => {
		const { alice, copyId } = await aliceWithCopy();
		await HOLDS.account(alice, copyId, start);
		await HOLDS.steam(alice, copyId, plus(start, 5 * HOUR));
		const now = plus(start, 6 * HOUR);
		const owner = await loadOwnerHold(alice.userId, null, now);
		expect(owner?.reason).toBe("steam");
		const early = { heldUntil: plus(end, HOUR) };
		expect(copyHold(owner, early, now)?.reason).toBe("steam");
		const late = { heldUntil: plus(end, 6 * HOUR) };
		expect(copyHold(owner, late, now)?.reason).toBe("bought");
	});

	test("signing up through Steam is one new account, not two reasons", async () => {
		const { alice, copyId } = await aliceWithCopy();
		await HOLDS.account(alice, copyId, start);
		await HOLDS.steam(alice, copyId, plus(start, 40));
		const now = plus(start, HOUR);
		expect((await loadOwnerHold(alice.userId, null, now))?.reason).toBe(
			"account"
		);
	});
});

describe("offers and listings made before the hold", () => {
	/** Alice offers her copy to Bob for his. */
	async function pendingOffer() {
		const { alice, copyId, itemId } = await aliceWithCopy();
		const bob = await makeTrader("bob");
		const [bobs = ""] = await giveStakeItems(bob, itemId, 1);
		const { id } = await sendOffer(
			alice,
			offerInput(bob, await getOrCreateSecret(bob.userId), {
				myItems: [copyId],
				theirItems: [bobs],
			})
		);
		return { alice, bob, bobs, copyId, id };
	}

	test("accepting waits for the hold; the partner is not told why", async () => {
		const { alice, bob, bobs, copyId, id } = await pendingOffer();
		await HOLDS.account(alice, copyId, hoursAgo(1));
		await expect(acceptOffer(bob, id)).rejects.toMatchObject({
			code: "ITEM_ON_HOLD",
			message: HELD_BY_OWNER,
		});
		expect(await ownerOf(copyId)).toBe(String(alice.userId));
		expect(await ownerOf(bobs)).toBe(String(bob.userId));
		expect((await TradeOfferModel.findById(id).lean())?.status).toBe("pending");
		await HOLDS.account(alice, copyId, hoursAgo(72));
		await acceptOffer(bob, id);
		expect(await ownerOf(copyId)).toBe(String(bob.userId));
	});

	test("a partner on hold cannot give their side", async () => {
		const { bob, bobs, id } = await pendingOffer();
		await HOLDS.bought(bob, bobs, hoursAgo(1));
		await expect(acceptOffer(bob, id)).rejects.toMatchObject({
			code: "ITEM_ON_HOLD",
			message: expect.stringContaining(SAYS.bought),
		});
	});

	test("a listing stays up: it can be bought or taken down", async () => {
		const { alice, copyId, itemId } = await aliceWithCopy();
		const [second = ""] = await giveStakeItems(alice, itemId, 1);
		const bob = await makeTrader("bob", { credits: 5000 });
		const sold = await createListing(alice, copyId, 900);
		const kept = await createListing(alice, second, 900);
		await HOLDS.account(alice, copyId, hoursAgo(1));
		await buyListing(bob, sold.id);
		await removeListing(alice, kept.id);
		expect(
			await InventoryItemModel.countDocuments({ itemId, userId: bob.userId })
		).toBe(1);
		expect(
			await InventoryItemModel.countDocuments({ itemId, userId: alice.userId })
		).toBe(1);
	});
});

describe("what a hold leaves alone", () => {
	test("a new account can receive items", async () => {
		const { alice, copyId } = await aliceWithCopy();
		const bob = await makeTrader("bob");
		await HOLDS.account(bob, "", hoursAgo(1));
		const secret = await getOrCreateSecret(bob.userId);
		const { id } = await sendOffer(
			alice,
			offerInput(bob, secret, { myItems: [copyId] })
		);
		await acceptOffer(bob, id);
		expect(await ownerOf(copyId)).toBe(String(bob.userId));
	});

	test("only the bought copy is held, not the others of its owner", async () => {
		const { alice, copyId, itemId } = await aliceWithCopy();
		const [other = ""] = await giveStakeItems(alice, itemId, 1);
		await HOLDS.bought(alice, copyId, hoursAgo(1));
		const rows = await tradeInventory(alice.userId);
		const refusalOf = (id: string) =>
			rows.find((row) => row.inventoryItemId === id)?.refusals?.trade;
		expect(refusalOf(copyId)).toContain(SAYS.bought);
		expect(refusalOf(other)).toBeUndefined();
		await createListing(alice, other, 900);
	});
});
