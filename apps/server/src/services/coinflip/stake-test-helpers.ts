// Test setup shared by the coinflip and jackpot test files: inventory rows of
// a player, and games from before Lucky Coins (#1770), which hold such rows.
// The site opens no new ones, so they are written here.
import {
	CoinflipItemModel,
	CoinflipModel,
	InventoryItemModel,
	JackpotItemModel,
	JackpotModel,
	mongoose,
	StoreItemModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { cleanItemText } from "../casino/common";
import type { TestUser } from "../casino/test-helpers";
import { holdItems } from "../inventory";
import { grantItems } from "../inventory/testing";
import type { GameRef } from "./escrow";
import { newCoinflipRoll, nextDrawTime } from "./fair";
import { nextNumber } from "./sequence";

/** Inventory rows (one store item each) owned by `user`; returns the row ids. */
export async function makeStakeItems(
	user: Pick<TestUser, "steamId" | "userId">,
	prices: number[]
): Promise<string[]> {
	const defs = await StoreItemModel.insertMany(
		prices.map((price, i) => ({
			name: `Item ${i} #FF0000`,
			price,
			quality: "Rare",
		}))
	);
	const ids: string[] = [];
	for (const def of defs) {
		// biome-ignore lint/performance/noAwaitInLoops: keeps the rows in price order
		const [row] = await grantItems(user, def._id);
		ids.push(String(row));
	}
	return ids;
}

/** Every inventory row of the user. */
export function inventoryOf(user: Pick<TestUser, "userId">) {
	return InventoryItemModel.find({ userId: user.userId }).lean();
}

/** Hold the inventory rows `ids` for a game; what its item rows keep of them. */
async function holdForGame(
	user: TestUser,
	ids: string[],
	game: GameRef,
	session: mongoose.ClientSession
) {
	const held = await holdItems(user.id, ids, game, session);
	const defs = await StoreItemModel.find({
		_id: { $in: held.map((copy) => copy.itemId) },
	})
		.session(session)
		.lean();
	const byId = new Map(defs.map((def) => [String(def._id), def]));
	return held.map((copy) => {
		const def = byId.get(String(copy.itemId));
		return {
			bankItemId: new mongoose.Types.ObjectId(copy.id),
			name: cleanItemText(def?.name),
			price: def?.price ?? 0,
			quality: def?.quality ?? "",
			steamId: user.steamId,
			storeItemId: copy.itemId,
			userId: user.userId,
		};
	});
}

const sumOf = (rows: readonly { price: number }[]) =>
	rows.reduce((total, row) => total + row.price, 0);

/** An open coinflip from before, holding the inventory rows `ids`; its number. */
export function openItemFlip(
	host: TestUser,
	hostSide: 1 | 2,
	ids: string[]
): Promise<number> {
	return withTransaction(async (session) => {
		const coinflipId = new mongoose.Types.ObjectId();
		const items = await holdForGame(
			host,
			ids,
			{ refId: coinflipId, refType: "Coinflip" },
			session
		);
		const number = await nextNumber("coinflip", session);
		await CoinflipModel.create(
			[
				{
					...newCoinflipRoll(),
					_id: coinflipId,
					hostId: host.userId,
					hostSide,
					hostSteamId: host.steamId,
					hostSum: sumOf(items),
					number,
					participantSide: hostSide === 1 ? 2 : 1,
				},
			],
			{ session }
		);
		await CoinflipItemModel.insertMany(
			items.map((item) => ({ ...item, coinflipId })),
			{ session }
		);
		return number;
	});
}

/** Put the inventory rows `ids` into the running round, as deposits were made before. */
export function enterRoundWithItems(
	user: TestUser,
	jackpotId: mongoose.Types.ObjectId,
	ids: string[]
): Promise<void> {
	return withTransaction(async (session) => {
		const items = await holdForGame(
			user,
			ids,
			{ refId: jackpotId, refType: "Jackpot" },
			session
		);
		const now = new Date();
		const round = await JackpotModel.findOneAndUpdate(
			{ _id: jackpotId },
			{
				$inc: { itemCount: items.length, sum: sumOf(items) },
				$push: {
					participants: {
						deposit: sumOf(items),
						firstDepositAt: now,
						itemCount: items.length,
						steamId: user.steamId,
						userId: user.userId,
					},
				},
				$set: { lastDepositAt: now },
			},
			{ returnDocument: "after", session }
		).lean();
		if ((round?.participants.length ?? 0) > 1 && !round?.drawAt) {
			await JackpotModel.updateOne(
				{ _id: jackpotId },
				{ $set: { drawAt: nextDrawTime(now) } },
				{ session }
			);
		}
		await JackpotItemModel.insertMany(
			items.map((item) => ({ ...item, jackpotId })),
			{ session }
		);
	});
}

/** Empty the inventory rows (`clearCollections` leaves them). */
export async function clearInventory(): Promise<void> {
	await InventoryItemModel.deleteMany({});
}
