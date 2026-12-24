// Australium Mine: dig, buy helpers, blast open a new vein (./smelt.ts pays the
// credits). Each action is one transaction, in which the idempotency layer
// marks its record, and answers with the mine after it.
import type {
	MineBlastResult,
	MineBuyResult,
	MineDigResult,
	MineState,
} from "@hype/contracts/mine";
import {
	emptyLevels,
	MINE_RULES,
	type MineHelperId,
	mineAdd,
	mineHitGrains,
	mineHits,
	mineIsFull,
	minePrice,
} from "@hype/contracts/mine-rules";
import { withTransaction } from "@hype/db/lib/tx";

import { type ObjectId, type Session, toObjectId } from "../farm/plot";
import { MINE_ERRORS } from "./errors";
import { type Mine, mineState, peekMine, saveMine, settled } from "./store";

export interface MineOptions {
	now?: Date;
}

export interface MineCtx {
	now: Date;
	session: Session;
	userId: ObjectId;
}

/** Runs one action on the mine, brought up to the server's time first. */
export const mineTx = <T>(
	userId: string,
	options: MineOptions,
	run: (ctx: MineCtx, mine: Mine, stored: Mine) => Promise<T>
): Promise<T> =>
	withTransaction(async (session: Session) => {
		const now = options.now ?? new Date();
		const id = toObjectId(userId);
		const stored = await peekMine(id, now, session);
		return run({ now, session, userId: id }, settled(stored, now), stored);
	});

/** The player's mine. Looking writes nothing. */
export async function getMine(
	userId: string,
	options: MineOptions = {}
): Promise<MineState> {
	const now = options.now ?? new Date();
	return mineState(await peekMine(toObjectId(userId), now), now);
}

/** A bundle of hits. The server's clock decides how many of them count. */
export const digMine = (
	userId: string,
	sent: number,
	options: MineOptions = {}
): Promise<MineDigResult> =>
	mineTx(userId, options, async ({ now, session }, mine, stored) => {
		const hits = mineHits(sent, mine.hitsAt.getTime(), now.getTime());
		const grains = hits.counted * mineHitGrains(mine.levels, mine.vein);
		const after = await saveMine(
			stored,
			{
				...mine,
				dug: mineAdd(mine.dug, grains),
				grains: mineAdd(mine.grains, grains),
				hitsAt: new Date(hits.used),
			},
			session
		);
		return {
			counted: hits.counted,
			state: await mineState(after, now, session),
		};
	});

/** The next levels of a helper, for the price the player saw. */
export const buyHelper = (
	userId: string,
	order: { count: number; from: number; helper: MineHelperId },
	options: MineOptions = {}
): Promise<MineBuyResult> =>
	mineTx(userId, options, async ({ now, session }, mine, stored) => {
		const level = mine.levels[order.helper];
		if (level >= MINE_RULES.levels) {
			throw MINE_ERRORS.helperFull();
		}
		if (level !== order.from) {
			throw MINE_ERRORS.changed();
		}
		const count = Math.min(order.count, MINE_RULES.levels - level);
		const grains = minePrice(order.helper, level, count);
		if (grains > mine.grains) {
			throw MINE_ERRORS.notEnoughOre();
		}
		const after = await saveMine(
			stored,
			{
				...mine,
				grains: mine.grains - grains,
				levels: { ...mine.levels, [order.helper]: level + count },
			},
			session
		);
		return { count, grains, state: await mineState(after, now, session) };
	});

/**
 * Blasts a full mine open: the ore and the helpers go, the next vein digs 10 %
 * faster. The bars of the day stay counted, so a blast brings no cheap bars.
 */
export const blastMine = (
	userId: string,
	from: number,
	options: MineOptions = {}
): Promise<MineBlastResult> =>
	mineTx(userId, options, async ({ now, session }, mine, stored) => {
		if (mine.vein !== from) {
			throw MINE_ERRORS.changed();
		}
		if (mine.vein >= MINE_RULES.veins) {
			throw MINE_ERRORS.lastVein();
		}
		if (!mineIsFull(mine.levels)) {
			throw MINE_ERRORS.notFull();
		}
		const after = await saveMine(
			stored,
			{
				...mine,
				dug: 0,
				dugAt: now,
				grains: 0,
				levels: emptyLevels(),
				vein: mine.vein + 1,
			},
			session
		);
		return { state: await mineState(after, now, session) };
	});
