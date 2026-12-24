// The player's mine: load it, bring it up to the server's time, write it once.
//
// Every write matches the version that was read. In a transaction a second
// writer meets a write conflict, which `withTransaction` runs again from the
// start; so two tabs share one clock and one store of ore and no second, hit
// or grain is ever counted twice.

import { farmDay, farmWeekState } from "@hype/contracts/farm-catalog";
import type { MineState } from "@hype/contracts/mine";
import {
	emptyLevels,
	MINE_IDLE_MS,
	type MineLevels,
	mineAdd,
	mineDug,
	mineSecondGrains,
} from "@hype/contracts/mine-rules";
import { MineModel, type mongoose } from "@hype/db";

import type { ObjectId, Session } from "../farm/plot";
import { paidThisWeek } from "../farm/weekly-pay";
import { MINE_ERRORS } from "./errors";

export interface Mine {
	_id?: mongoose.Types.ObjectId;
	barDay: string;
	bars: number;
	dug: number;
	dugAt: Date;
	grains: number;
	hitsAt: Date;
	levels: MineLevels;
	userId: ObjectId;
	v: number;
	vein: number;
}

/** What a player who never dug has; nothing is written for a look. */
const newMine = (userId: ObjectId, now: Date): Mine => ({
	barDay: "",
	bars: 0,
	dug: 0,
	dugAt: now,
	grains: 0,
	hitsAt: new Date(0),
	levels: emptyLevels(),
	userId,
	v: 0,
	vein: 0,
});

export async function peekMine(
	userId: ObjectId,
	now: Date,
	session?: Session
): Promise<Mine> {
	const row = await MineModel.findOne(
		{ userId },
		{},
		session ? { session } : {}
	).lean<Mine>();
	return row
		? { ...row, levels: { ...emptyLevels(), ...row.levels } }
		: newMine(userId, now);
}

/** Bars smelted this UTC day. */
export const barsToday = (mine: Mine, now: Date): number =>
	mine.barDay === farmDay(now) ? mine.bars : 0;

/** The mine with the helpers' work up to `now` in its store. */
export function settled(mine: Mine, now: Date): Mine {
	const work = mineDug(
		mineSecondGrains(mine.levels, mine.vein),
		mine.dugAt.getTime(),
		now.getTime()
	);
	return {
		...mine,
		dug: mineAdd(mine.dug, work.grains),
		dugAt: new Date(work.since),
		grains: mineAdd(mine.grains, work.grains),
	};
}

/**
 * Writes `next` in place of `mine`, only while nobody else wrote since it was
 * read. A first write creates the row: `userId` is unique, so of two first
 * writes one wins and the other runs again.
 */
export async function saveMine(
	mine: Mine,
	next: Mine,
	session: Session
): Promise<Mine> {
	const { _id, userId, v, ...fields } = next;
	if (!mine._id) {
		const [created] = await MineModel.create([{ ...fields, userId, v: 1 }], {
			session,
		});
		if (!created) {
			throw MINE_ERRORS.busy();
		}
		return { ...next, _id: created._id, v: 1 };
	}
	const saved = await MineModel.updateOne(
		{ _id: mine._id, v: mine.v },
		{ $inc: { v: 1 }, $set: fields },
		{ session }
	);
	if (saved.modifiedCount !== 1) {
		throw MINE_ERRORS.busy();
	}
	return { ...next, v: mine.v + 1 };
}

/** The mine as the page shows it at `now`. */
export async function mineState(
	mine: Mine,
	now: Date,
	session?: Session
): Promise<MineState> {
	const current = settled(mine, now);
	const work = mineDug(
		mineSecondGrains(mine.levels, mine.vein),
		mine.dugAt.getTime(),
		now.getTime()
	);
	return {
		away: {
			grains: current.grains - mine.grains,
			seconds: work.seconds,
			stopped: work.stopped,
		},
		bars: barsToday(mine, now),
		dug: current.dug,
		grains: current.grains,
		levels: current.levels,
		now: now.toISOString(),
		secondsLeft: Math.max(0, MINE_IDLE_MS / 1000 - work.seconds),
		vein: mine.vein,
		week: farmWeekState(await paidThisWeek(mine.userId, now, session), now),
	};
}
