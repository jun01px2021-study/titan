// Lottery auto buy (#1226): one request buys N random free ticket numbers
// (at most LOTTERY_BATCH_MAX) in one transaction. Every ticket costs and
// counts like one bought from the grid (lottery-play.ts buyTickets: 1 lucky
// coin, one ticket row, the lottery's ticket count), so the odds per ticket
// are the same. Numbers are drawn from the free numbers of the grid the page
// shows (from the lowest gap), reaching past it only when it has too few. The
// batch buys what the lucky coins pay for and stops there; an error rolls the
// whole batch back, so nothing is charged. The answer is also kept as a
// finished bulk job (#1721).
import {
	LOTTERY_BATCH_MAX,
	type LotteryBatchResult,
	type LotteryBatchStop,
} from "@hype/contracts/casino";
import {
	LOTTERY_RULES,
	LotteryModel,
	LotteryTicketModel,
	ProfileModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import { debit, InsufficientFunds } from "@hype/db/lib/wallet";

import { newJobId, recordFinished } from "../bulk-jobs/record";
import {
	affordableUnits,
	batchCount,
	batchTake,
	pickFree,
	withRetries,
} from "../core/batch-action";
import { CasinoError, isDuplicateKey } from "./errors";
import { lowestGap } from "./lottery-reads";
import type { Actor } from "./safe";
import type { ObjectId, Session } from "./types";

/** Tries of one auto buy when someone else bought a picked number first. */
const BUY_ROUNDS = 3;

/**
 * Free ticket numbers to draw from: the grid's range (from the lowest gap,
 * LOTTERY_RULES.gridSize numbers or `want`, whichever is more), grown until
 * it holds `want` free numbers or reaches the highest ticket. `to` is
 * exclusive; `taken` holds the sold numbers inside the range.
 */
async function freeRange(lotteryId: ObjectId, want: number, session: Session) {
	const from = (await lowestGap(lotteryId)) + 1;
	const step = Math.max(LOTTERY_RULES.gridSize, want);
	const last = LOTTERY_RULES.maxTicket + 1;
	const taken = new Set<number>();
	let scanned = from;
	let to = Math.min(last, from + step);
	for (;;) {
		// biome-ignore lint/performance/noAwaitInLoops: each pass reads the next stretch only when the last had too few free numbers
		const rows = await LotteryTicketModel.find(
			{ lotteryId, ticket: { $gte: scanned, $lt: to } },
			{ _id: 0, ticket: 1 },
			{ session }
		).lean<{ ticket: number }[]>();
		for (const row of rows) {
			taken.add(row.ticket);
		}
		const free = to - from - taken.size;
		if (free >= want || to >= last) {
			return { free, from, taken, to };
		}
		scanned = to;
		to = Math.min(last, to + step);
	}
}

function batchMessage(
	bought: number,
	requested: number,
	stop: LotteryBatchStop | null
): string {
	const tickets = bought === 1 ? "1 random ticket" : `${bought} random tickets`;
	const coins = bought === 1 ? "1 lucky coin" : `${bought} lucky coins`;
	const line = `Bought ${tickets} for ${coins}.`;
	if (stop === "balance") {
		return `${line} Out of lucky coins after ${bought} of ${requested}.`;
	}
	if (stop === "tickets") {
		return `${line} No more free ticket numbers were left.`;
	}
	return line;
}

async function buyRound(
	user: Actor,
	lotteryId: string,
	requested: number
): Promise<LotteryBatchResult> {
	return await withTransaction(async (session) => {
		const lottery = await LotteryModel.findOne(
			{ _id: lotteryId, status: "open" },
			{ _id: 1 },
			{ session }
		).lean();
		if (!lottery) {
			throw new CasinoError(
				409,
				"LOTTERY_ENDED",
				"This lottery has already ended! Please refresh for the next one."
			);
		}
		const profile = await ProfileModel.findOne(
			{ userId: user.id },
			{ luckycoins: 1 },
			{ session }
		).lean<{ luckycoins?: number }>();
		const affordable = affordableUnits(
			profile?.luckycoins ?? 0,
			LOTTERY_RULES.ticketCost
		);
		if (affordable < 1) {
			throw new CasinoError(
				400,
				"INSUFFICIENT",
				"You need 1 lucky coin to buy a ticket."
			);
		}
		const want = Math.min(requested, affordable);
		const range = await freeRange(lottery._id, want, session);
		const { short } = batchTake(requested, {
			affordable,
			available: range.free,
		});
		const tickets = pickFree(range.from, range.to, range.taken, want).sort(
			(a, b) => a - b
		);
		if (tickets.length === 0) {
			throw new CasinoError(
				409,
				"NO_TICKETS_LEFT",
				"Every ticket number in this lottery is taken."
			);
		}
		const spent = tickets.length * LOTTERY_RULES.ticketCost;
		const luckycoins = await debit(user.id, "luckycoins", spent, {
			meta: { count: tickets.length, random: true },
			reason: "casino.lottery.tickets",
			ref: { id: lottery._id, type: "Lottery" },
			session,
		});
		const now = new Date();
		await LotteryTicketModel.insertMany(
			tickets.map((ticket) => ({
				createdAt: now,
				lotteryId: lottery._id,
				steamId: user.steamId ?? undefined,
				ticket,
				userId: user.id,
			})),
			{ ordered: true, session }
		);
		const counted = await LotteryModel.findOneAndUpdate(
			{ _id: lottery._id, status: "open" },
			{ $inc: { ticketCount: tickets.length } },
			{ projection: { ticketCount: 1 }, returnDocument: "after", session }
		).lean<{ ticketCount: number }>();
		if (!counted) {
			throw new CasinoError(409, "LOTTERY_ENDED", "This lottery has ended.");
		}
		const myTickets = await LotteryTicketModel.countDocuments(
			{ lotteryId: lottery._id, userId: user.id },
			{ session }
		);
		let stop: LotteryBatchStop | null = null;
		if (short) {
			stop = short === "supply" ? "tickets" : "balance";
		}
		const jobId = newJobId();
		const result: LotteryBatchResult = {
			jobId,
			luckycoins,
			message: batchMessage(tickets.length, requested, stop),
			myTickets,
			requested,
			spent,
			stop,
			ticketCount: counted.ticketCount,
			tickets,
		};
		await recordFinished(
			{
				detail: { kind: "lottery", result },
				done: tickets.length,
				jobId,
				total: requested,
				userId: user.id,
			},
			session
		);
		return result;
	});
}

/**
 * Buy `count` random free tickets in the open lottery `lotteryId`, 1 lucky
 * coin each, in one transaction (see the top of this file). A number someone
 * else bought in the meantime makes the batch pick again.
 */
export async function buyRandomTickets(
	user: Actor,
	input: { count: number; lotteryId: string }
): Promise<LotteryBatchResult> {
	const requested = batchCount(
		input.count,
		LOTTERY_BATCH_MAX,
		() =>
			new CasinoError(
				400,
				"INVALID_AMOUNT",
				`Auto buy takes 1 to ${LOTTERY_BATCH_MAX} tickets at once.`
			)
	);
	try {
		return await withRetries(
			() => buyRound(user, input.lotteryId, requested),
			isDuplicateKey,
			BUY_ROUNDS
		);
	} catch (error) {
		if (isDuplicateKey(error)) {
			throw CasinoError.wrap(
				error,
				409,
				"TICKET_TAKEN",
				"Those tickets were just bought by someone else. Try again."
			);
		}
		if (error instanceof InsufficientFunds) {
			throw CasinoError.wrap(
				error,
				400,
				"INSUFFICIENT",
				"You do not have enough lucky coins.",
				{ required: error.required }
			);
		}
		throw error;
	}
}
