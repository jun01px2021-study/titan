// A pet that changes hands (#1608): by every way an item can leave, its new
// owner gets the very same pet, with all it is made of, the slot it was worn in
// is empty, and the title that was on it stays with the player who had it. What the other side sees before is checked in
// ./pet-shown.test.ts.
//
// Run: bun test src/services/inventory/pets/pet-moves.test.ts
import { beforeEach, describe, expect, test } from "bun:test";
import { PET_SLOT_ID, type PetCopy } from "@hype/contracts/pets";
import { PET_TITLE_ITEM_TYPE } from "@hype/contracts/pets/title-item";
import {
	BirthdayGiftModel,
	InventoryItemModel,
	LoadoutSlotModel,
	mongoose,
	StoreItemModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import type { GiftDoc } from "../../birthday-gifts/common";
import { giveContents, takeItems } from "../../birthday-gifts/contents";
import { assertGiftContents } from "../../birthday-gifts/rules";
import {
	buyListing,
	createListing,
	removeListing,
} from "../../market/listings";
import { acceptOffer } from "../../market/trades";
import { unwrapItem, wrapItem } from "../gift-wrap";
import { ensureGiftWrapItem, GIFT_WRAP_ID } from "../gift-wrap-item";
import {
	actor,
	giveCopy,
	makePlayer,
	makeStoreItem,
	type Player,
	rowIdOf,
	sendTrade,
	serialOfRow,
	setupHistoryDb,
} from "../history-test-helpers";
import { awardHeldItems, holdItems, releaseHeldItems } from "../holds";
import { equipItem, unequipSlot } from "../loadout";
import { givePet, testPet } from "./testing";
import { setPetTitle } from "./titles";

setupHistoryDb();

/** Everything a pet can have that is not its normal value. */
const REX: Partial<PetCopy> = {
	food: 42,
	gender: "male",
	generation: 2,
	grownAt: new Date("2026-12-27T12:00:00Z"),
	litters: 3,
	name: "Rex",
	parents: [11, 12],
	restsUntil: new Date("2027-01-06T12:00:00Z"),
	xp: 777,
};
/** It is Unusual too (#1949): Burning Flames. */
const REX_EFFECT = 13;

interface Move {
	from: Player;
	id: string;
	/** The copy's number, the same wherever it goes. */
	serial: number;
	to: Player;
}

const staked = async ({ from, id }: Move, refType: string) => {
	const ref = { refId: new mongoose.Types.ObjectId(), refType };
	await withTransaction((session) =>
		holdItems(from.userId, [id], ref, session)
	);
	return ref;
};

/** A worn pet is refused as a gift or a present (#1899): then take it off. */
async function refusedWhileWorn(from: Player, give: () => Promise<unknown>) {
	await expect(give()).rejects.toThrow("Unequip it first");
	await unequipSlot(from, 0, PET_SLOT_ID);
	// The other preset still wears it.
	await expect(give()).rejects.toThrow("Unequip it first");
	await unequipSlot(from, 1, PET_SLOT_ID);
}

/** Send the pet as a birthday gift and give what is in it to `receiver`. */
async function birthdayGift({ from, id, to }: Move, receiver: Player) {
	await refusedWhileWorn(from, () =>
		assertGiftContents(from.userId, { items: [id] })
	);
	const giftId = new mongoose.Types.ObjectId();
	await withTransaction(async (session) => {
		const checked = await assertGiftContents(
			from.userId,
			{ items: [id] },
			session
		);
		const items = await takeItems(from.userId, checked, giftId, session);
		await BirthdayGiftModel.create(
			[
				{
					_id: giftId,
					birthdayYear: 2026,
					items,
					receiverId: to.userId,
					receiverSteamId: to.steamId,
					senderId: from.userId,
					senderSteamId: from.steamId,
				},
			],
			{ session }
		);
	});
	// Read again: what the gift stored is what comes out.
	const gift = await BirthdayGiftModel.findById(giftId)
		.orFail()
		.lean<GiftDoc>();
	await withTransaction((session) => giveContents(gift, receiver, session));
}

async function wrap({ from, id }: Move): Promise<void> {
	const paper = await StoreItemModel.findOne({
		legacyId: GIFT_WRAP_ID,
	}).orFail();
	await giveCopy(from, paper._id);
	await refusedWhileWorn(from, () => wrapItem(from, id));
	await wrapItem(from, id);
}

/** Every way out of an inventory, and whose the pet is at the end. */
const MOVES: [string, "from" | "to", (move: Move) => Promise<unknown>][] = [
	[
		"a trade",
		"to",
		async ({ from, id, to }) =>
			acceptOffer(actor(to), await sendTrade(from, to, [id])),
	],
	[
		"a sale on the Marketplace",
		"to",
		async ({ from, id, to }) => {
			const listing = await createListing(actor(from), id, 500);
			await buyListing(actor(to), listing.id);
		},
	],
	[
		"a listing that is taken down",
		"from",
		async ({ from, id }) => {
			const listing = await createListing(actor(from), id, 500);
			await removeListing(actor(from), listing.id);
		},
	],
	["a birthday gift", "to", (move) => birthdayGift(move, move.to)],
	[
		"a birthday gift that comes back",
		"from",
		(move) => birthdayGift(move, move.from),
	],
	[
		"a present that is traded and unwrapped",
		"to",
		async (move) => {
			await wrap(move);
			await acceptOffer(
				actor(move.to),
				await sendTrade(move.from, move.to, [move.id])
			);
			await unwrapItem(move.to, await rowIdOf(move.serial));
		},
	],
	[
		"a stake that is won",
		"to",
		async (move) => {
			const ref = await staked(move, "Coinflip");
			await withTransaction((session) => awardHeldItems(ref, move.to, session));
		},
	],
	[
		"a stake that comes back",
		"from",
		async (move) => releaseHeldItems(await staked(move, "Coinflip")),
	],
	[
		"an auction",
		"to",
		async (move) => {
			const ref = await staked(move, "Auction");
			await withTransaction((session) =>
				awardHeldItems(ref, move.to, session, { event: "sold" })
			);
		},
	],
];

const wornBy = (player: Player) =>
	LoadoutSlotModel.countDocuments({
		slot: PET_SLOT_ID,
		userId: player.userId,
	});

describe("a pet after", () => {
	let move: Move;
	let title: string;

	beforeEach(async () => {
		await ensureGiftWrapItem();
		const from = await makePlayer("ann", { credits: 100_000 });
		const to = await makePlayer("bob", { credits: 100_000 });
		const { id } = await givePet(from, REX, REX_EFFECT);
		move = { from, id, serial: await serialOfRow(id), to };
		const words = await makeStoreItem({
			function: "FF4040",
			name: "Pet Title: Bites Spies",
			type: PET_TITLE_ITEM_TYPE,
		});
		title = (await giveCopy(from, words._id)).id;
		await setPetTitle(from, id, { earned: null, id: title });
		// Worn in two presets, so it leaves both.
		await equipItem(from, id, 0, PET_SLOT_ID);
		await equipItem(from, id, 1, PET_SLOT_ID);
	});

	test.each(MOVES)(
		"%s is the same pet, worn by nobody",
		async (_, whose, go) => {
			await go(move);
			const copy = await InventoryItemModel.findOne({
				serial: move.serial,
			}).lean();
			expect(String(copy?.userId)).toBe(String(move[whose].userId));
			expect(copy?.pet as unknown).toEqual(testPet(REX));
			expect(copy?.unusual).toBe(REX_EFFECT);
			expect(copy?.wrap ?? null).toBeNull();
			expect(await wornBy(move.from)).toBe(0);
			expect(await wornBy(move.to)).toBe(0);
			const left = await InventoryItemModel.findById(title).lean();
			expect(String(left?.userId)).toBe(String(move.from.userId));
			expect(left?.onPet ?? null).toBeNull();
		}
	);
});

test("another pet of the same item stays on", async () => {
	const ann = await makePlayer("ann");
	const bob = await makePlayer("bob");
	const worn = await givePet(ann, { name: "One" });
	const other = await givePet(ann, { name: "Two" });
	await equipItem(ann, worn.id, 0, PET_SLOT_ID);
	await acceptOffer(actor(bob), await sendTrade(ann, bob, [other.id]));
	expect(await wornBy(ann)).toBe(1);
});
