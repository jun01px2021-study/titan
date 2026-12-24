// Pays creators for the sales their code brought in (#538). The daily job
// calls `payCreatorCredits`. Each batch is one transaction: the sale rows turn
// to paid and the credits arrive together, so a run that stops halfway or
// starts twice never pays a sale twice.
//
// A code pays at most its `monthMaxCents` per calendar month (UTC). Sales
// above that turn to paid with what was left, down to 0. Sales of a code that
// is off, or of a banned creator, wait.
import { CreatorCodeModel, CreatorCodeSaleModel, ProfileModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import { credit } from "@hype/db/lib/wallet";

import { notify } from "../core/notifications";
import { skipsOf } from "../progression/seasons/rewards";
import { monthStart } from "./creator-codes";
import type { ClientSession, ObjectId } from "./types";

/** Sales in one transaction. */
const BATCH = 500;

export interface CreatorPayRun {
	/** Codes that got credits. */
	codes: number;
	errors: string[];
	paidCents: number;
	sales: number;
}

interface Payout {
	paidCents: number;
	sales: number;
}

const dollars = (cents: number) =>
	`$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}`;

/** Credits (cents) a code paid since the start of the month. */
async function paidThisMonth(
	codeId: ObjectId,
	now: Date,
	session: ClientSession
): Promise<number> {
	const [row] = await CreatorCodeSaleModel.aggregate<{ cents: number }>([
		{ $match: { codeId, paidAt: { $gte: monthStart(now) } } },
		{ $group: { _id: null, cents: { $sum: "$paidCents" } } },
	]).session(session);
	return row?.cents ?? 0;
}

/** Pay the oldest waiting sales of one code. */
const payBatch = (codeId: ObjectId, now: Date): Promise<Payout> =>
	withTransaction(async (session) => {
		// Written first: a second run for this code conflicts and starts over.
		const code = await CreatorCodeModel.findOneAndUpdate(
			{ _id: codeId, disabledAt: null },
			{ $set: { lastPaidAt: now } },
			{ session }
		).lean<{ code: string; monthMaxCents: number; userId: ObjectId }>();
		if (!code) {
			return { paidCents: 0, sales: 0 };
		}
		const rows = await CreatorCodeSaleModel.find(
			{ codeId, status: "waiting" },
			{ creditCents: 1 },
			{ session }
		)
			.sort({ createdAt: 1 })
			.limit(BATCH)
			.lean<{ _id: ObjectId; creditCents: number }[]>();
		if (rows.length === 0) {
			return { paidCents: 0, sales: 0 };
		}
		const before = await paidThisMonth(codeId, now, session);
		let left = Math.max(0, code.monthMaxCents - before);
		let paidCents = 0;
		const writes = rows.map((row) => {
			const pay = Math.min(left, row.creditCents);
			left -= pay;
			paidCents += pay;
			return {
				updateOne: {
					filter: { _id: row._id, status: "waiting" as const },
					update: {
						$set: { paidAt: now, paidCents: pay, status: "paid" as const },
					},
				},
			};
		});
		const done = await CreatorCodeSaleModel.bulkWrite(writes, { session });
		if (done.modifiedCount !== rows.length) {
			throw new Error("creator sales changed during their payout");
		}
		if (paidCents > 0) {
			await credit(code.userId, "credits", paidCents, {
				meta: { sales: rows.length },
				reason: "creator.code",
				ref: { id: codeId, type: "CreatorCode" },
				session,
			});
			await notify(
				{
					href: "/promotions",
					message: `Your creator code ${code.code} earned you ${dollars(paidCents)} in credits.`,
					recipientId: code.userId,
					title: "Creator code credits",
					type: "creator.code",
				},
				session
			);
		}
		return { paidCents, sales: rows.length };
	});

/** Of these creators, the ones who are banned or whose account is gone. */
async function heldBack(
	codes: { userId: ObjectId }[],
	now: Date
): Promise<Set<string>> {
	const profiles = await ProfileModel.find(
		{ userId: { $in: codes.map((c) => c.userId) } },
		{ steamId: 1, userId: 1 }
	).lean<{ steamId: string; userId: ObjectId }[]>();
	const known = new Set(profiles.map((p) => String(p.userId)));
	const skips = await skipsOf(
		profiles.map((p, i) => ({
			rank: i + 1,
			steamId: p.steamId,
			userId: p.userId,
		})),
		now
	);
	return new Set(
		codes
			.map((c) => String(c.userId))
			.filter((id) => {
				const skip = skips.get(id);
				return !known.has(id) || skip === "banned" || skip === "deleted";
			})
	);
}

/** Pay every code its waiting sales. One that fails stops no other. */
export async function payCreatorCredits(
	now = new Date(),
	signal?: AbortSignal
): Promise<CreatorPayRun> {
	const run: CreatorPayRun = { codes: 0, errors: [], paidCents: 0, sales: 0 };
	const codes = await CreatorCodeModel.find(
		{ disabledAt: null },
		{ userId: 1 }
	).lean<{ _id: ObjectId; userId: ObjectId }[]>();
	const skip = await heldBack(codes, now);
	for (const code of codes) {
		if (skip.has(String(code.userId))) {
			continue;
		}
		let codeCents = 0;
		try {
			for (;;) {
				if (signal?.aborted) {
					break;
				}
				// biome-ignore lint/performance/noAwaitInLoops: one batch after the other keeps the month limit exact
				const batch = await payBatch(code._id, now);
				codeCents += batch.paidCents;
				run.sales += batch.sales;
				if (batch.sales < BATCH) {
					break;
				}
			}
		} catch (error) {
			run.errors.push(error instanceof Error ? error.message : String(error));
		}
		run.paidCents += codeCents;
		run.codes += codeCents > 0 ? 1 : 0;
	}
	return run;
}
