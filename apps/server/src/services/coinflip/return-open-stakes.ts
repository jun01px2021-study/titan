// Item stakes that still wait for another player in a game from before Lucky
// Coins (#1770): counted, then returned in full. Each return is the game's own
// (cancelOpenFlips, refundLoneParticipant): one transaction that first closes
// the game with a conditional write, so a second or parallel run finds
// nothing and returns nothing. A jackpot round with two or more players is
// left to its draw, minutes later.
import {
	CoinflipItemModel,
	CoinflipModel,
	GameDuelModel,
	GameJackpotRoundModel,
	GameTowerRunModel,
	JackpotModel,
	type mongoose,
} from "@hype/db";

import { cancelOpenFlips } from "./coinflips";
import { refundLoneParticipant } from "./jackpot-refund";
import { invalidateCoinflipReads } from "./read-cache";

type Log = (message: string, data?: Record<string, unknown>) => void;

const WHY =
	"is now played with Lucky Coins, so your items were returned to your inventory.";

/** Games that hold items; those with `coins` go on as they are. */
const WITH_ITEMS = { coins: { $not: { $gt: 0 } }, ended: false } as const;
const OPEN_FLIP = { ...WITH_ITEMS, participantId: null } as const;

/** What open games of chance hold right now; the in-game ones settle or refund themselves. */
export async function countOpenStakes() {
	const flips = await CoinflipModel.find(OPEN_FLIP)
		.select("_id")
		.lean<{ _id: mongoose.Types.ObjectId }[]>();
	const [coinflipItems, rounds, gameJackpots, gameDuels, gameTowers] =
		await Promise.all([
			CoinflipItemModel.countDocuments({
				coinflipId: { $in: flips.map((f) => f._id) },
			}),
			JackpotModel.find({
				...WITH_ITEMS,
				"participants.0": { $exists: true },
			})
				.select("itemCount participants.userId")
				.lean<{ itemCount: number; participants: unknown[] }[]>(),
			GameJackpotRoundModel.countDocuments({ status: "open" }),
			GameDuelModel.countDocuments({
				stakeCents: { $gt: 0 },
				status: "open",
			}),
			GameTowerRunModel.countDocuments({ status: "active" }),
		]);
	return {
		coinflipItems,
		coinflips: flips.length,
		gameDuels,
		gameJackpots,
		gameTowers,
		jackpotItems: rounds.reduce((n, r) => n + r.itemCount, 0),
		jackpotPlayers: rounds.reduce((n, r) => n + r.participants.length, 0),
	};
}

/** Return every open flip and a lone jackpot entry to their owners; one log line each. */
export async function returnOpenStakes(
	log: Log,
	now = new Date()
): Promise<{ coinflips: number; items: number; jackpots: number }> {
	const totals = { coinflips: 0, items: 0, jackpots: 0 };
	await cancelOpenFlips(OPEN_FLIP, {
		message: `The game ${WHY}`,
		now,
		onCancelled: ({ hostId, items, number }) => {
			totals.coinflips += 1;
			totals.items += items;
			log("open coinflip returned", { items, number, userId: hostId });
		},
	});
	const rounds = await JackpotModel.find({
		...WITH_ITEMS,
		participants: { $size: 1 },
	})
		.select("_id round")
		.lean<{ _id: mongoose.Types.ObjectId; round: number }[]>();
	for (const { _id, round } of rounds) {
		// biome-ignore lint/performance/noAwaitInLoops: one transaction per round
		const back = await refundLoneParticipant(_id, now, `The game ${WHY}`);
		if (back) {
			totals.jackpots += 1;
			totals.items += back.items;
			log("lone jackpot entry returned", {
				items: back.items,
				round,
				userId: back.userIds[0],
			});
		}
	}
	if (totals.jackpots > 0) {
		invalidateCoinflipReads();
	}
	return totals;
}
