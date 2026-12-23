// Item stakes that wait for another player while item stakes are closed
// (#1770): counted, then returned in full. Each return is the game's own
// (cancelCoinflip, refundLoneParticipant): one transaction that first closes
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
	NotificationModel,
} from "@hype/db";

import { cancelCoinflip } from "./coinflips";
import { CoinflipError } from "./errors";
import { refundLoneParticipant } from "./jackpot";
import { invalidateCoinflipReads } from "./read-cache";

type Log = (message: string, data?: Record<string, unknown>) => void;

const WHY =
	"changes to Lucky Coins, so your items were returned to your inventory.";

const OPEN_FLIP = { ended: false, participantId: null } as const;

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
				ended: false,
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
	const flips = await CoinflipModel.find(OPEN_FLIP)
		.select("hostId hostSteamId number")
		.sort({ number: 1 })
		.limit(500)
		.lean<
			{
				hostId: mongoose.Types.ObjectId;
				hostSteamId: string;
				number: number;
			}[]
		>();
	for (const { hostId, hostSteamId, number } of flips) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: one transaction per flip
			const { returned } = await cancelCoinflip(
				{ name: "", steamId: hostSteamId, userId: hostId },
				number,
				(session) =>
					NotificationModel.create(
						[
							{
								category: "casino",
								createdAt: now,
								message: `The game ${WHY}`,
								payload: { coinflip: number, href: "/casino/coinflips" },
								recipientId: hostId,
								title: `Coinflip #${number}`,
								type: "coinflip.returned",
							},
						],
						{ session }
					)
			);
			totals.coinflips += 1;
			totals.items += returned;
			log("open coinflip returned", {
				items: returned,
				number,
				userId: String(hostId),
			});
		} catch (error) {
			// Joined or cancelled meanwhile: nothing left to return.
			if (!(error instanceof CoinflipError)) {
				throw error;
			}
		}
	}
	const rounds = await JackpotModel.find({
		ended: false,
		participants: { $size: 1 },
	})
		.select("_id round")
		.lean<{ _id: mongoose.Types.ObjectId; round: number }[]>();
	for (const { _id, round } of rounds) {
		// biome-ignore lint/performance/noAwaitInLoops: one transaction per round
		const back = await refundLoneParticipant(_id, now, `The game ${WHY}`);
		if (back) {
			totals.jackpots += 1;
			totals.items += back.returned;
			log("lone jackpot entry returned", {
				items: back.returned,
				round,
				userId: back.userId,
			});
		}
	}
	if (totals.jackpots > 0) {
		invalidateCoinflipReads();
	}
	return totals;
}
