// Hold the Beat (#210): the start of a round. The coins are taken and the clock
// starts here, on the server; how a round ends is in rhythm-end.ts, the notes
// are made in rhythm-notes.ts and the reads are in rhythm-views.ts.
import type { StartRhythmInput } from "@hype/contracts/rhythm";
import { RHYTHM_GRACE_MS, RHYTHM_ROUND_MS } from "@hype/contracts/rhythm-rules";
import { mongoose, RhythmRoundModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { type GameRef, stakeCoins } from "../coinflip/escrow";
import { assertNotTradeBanned } from "../core/trade-bans";
import { CasinoError, isDuplicateKey } from "./errors";
import { makeRhythmNotes, packRhythm } from "./rhythm-notes";
import type { ObjectId } from "./types";

export interface RhythmRow {
	_id: ObjectId;
	bpm: number;
	capped: boolean;
	closesAt: Date;
	coins: number;
	createdAt: Date;
	extra: number;
	good: number;
	missed: number;
	notes: number[];
	outcome?: "played" | "returned" | "timeout" | null;
	payout: number;
	perfect: number;
	presses: number[];
	score: number;
	settledAt?: Date | null;
	spread?: number | null;
	status: "open" | "refunded" | "settled";
	tooExact: boolean;
	userId: ObjectId;
}

export const rhythmRef = (refId: ObjectId): GameRef => ({
	refId,
	refType: "Rhythm",
});

const running = (cause?: unknown) =>
	new CasinoError(
		409,
		"ROUND_OPEN",
		"You already have a round that runs. No coins were taken.",
		{ cause }
	);

/**
 * Take the coins and open a round, or do nothing. There is one open round for
 * a player (unique index), so a second tab gets ROUND_OPEN. The caller ends an
 * old round first (endOverdueRhythm).
 */
export async function startRhythm(
	userId: string,
	{ coins }: StartRhythmInput,
	now = new Date()
): Promise<void> {
	const id = new mongoose.Types.ObjectId(userId);
	const { bpm, notes } = makeRhythmNotes();
	try {
		await withTransaction(async (session) => {
			await assertNotTradeBanned({ userId: id }, [], now, session);
			const open = await RhythmRoundModel.exists({
				status: "open",
				userId: id,
			}).session(session);
			if (open) {
				throw running();
			}
			const [round] = await RhythmRoundModel.create(
				[
					{
						bpm,
						closesAt: new Date(
							now.getTime() + RHYTHM_ROUND_MS + RHYTHM_GRACE_MS
						),
						coins,
						createdAt: now,
						notes: notes.map(packRhythm),
						userId: id,
					},
				],
				{ session }
			);
			if (!round) {
				throw new Error("the rhythm round was not made");
			}
			await stakeCoins(rhythmRef(round._id), id, coins, session);
		});
	} catch (error) {
		throw isDuplicateKey(error) ? running(error) : error;
	}
}
