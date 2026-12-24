// One run of the Black vs White job (#380), every minute.
import { tugPulled } from "@hype/contracts/tug-of-war-rules";
import { type TugEvent, TugEventModel } from "@hype/db";

import { queueInGameBroadcast } from "../casino/common";
import { scoreLine } from "./chat";
import { foldUntil } from "./fold";
import { nextStep, scoresOf } from "./score";
import { finishTug, payTug } from "./settle";

/** The game chat says the score this often. */
const CHAT_MS = 30 * 60_000;

/**
 * Adds up all XP that is ready. Ends the event when a side has the rope at its
 * end, or when the last XP before the end is in.
 */
export async function moveRope(
	live: TugEvent,
	now: Date,
	signal?: AbortSignal
): Promise<{ ended: boolean; event: TugEvent }> {
	let event = live;
	while (!signal?.aborted) {
		if (
			event.foldedTo >= event.endsAt ||
			tugPulled(scoresOf(event), event.pullXp)
		) {
			// biome-ignore lint/performance/noAwaitInLoops: the last step
			return { ended: await finishTug(event, now), event };
		}
		const to = nextStep(event, now);
		const next = to ? await foldUntil(event, to) : null;
		if (!next) {
			break;
		}
		event = next;
	}
	return { ended: false, event };
}

/** Says the score in the game chat, one run per half hour. */
async function sayScore(event: TugEvent, now: Date): Promise<void> {
	if (now >= event.endsAt) {
		return;
	}
	const claim = await TugEventModel.updateOne(
		{
			_id: event._id,
			chatAt: { $lte: new Date(now.getTime() - CHAT_MS) },
			status: "live",
		},
		{ $set: { chatAt: now } }
	);
	if (claim.modifiedCount > 0) {
		await queueInGameBroadcast({ chat: scoreLine(event.name, event) });
	}
}

export async function runTugOfWar(
	now: Date = new Date(),
	signal?: AbortSignal
): Promise<{ ended: boolean; rewarded: number }> {
	const live = await TugEventModel.findOne({ status: "live" }).lean<TugEvent>();
	let ended = false;
	if (live) {
		const moved = await moveRope(live, now, signal);
		({ ended } = moved);
		if (!ended) {
			await sayScore(moved.event, now);
		}
	}
	const owed = await TugEventModel.find({
		rewardsPaidAt: null,
		status: "ended",
	}).lean<TugEvent[]>();
	let rewarded = 0;
	for (const event of owed) {
		// biome-ignore lint/performance/noAwaitInLoops: one event after the other
		rewarded += await payTug(event, now, signal);
	}
	return { ended, rewarded };
}
