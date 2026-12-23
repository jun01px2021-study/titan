// The levels a player crossed without a reward before #1701, read off the XP
// rows: each one keeps the score before and after it. levelup-payback.ts pays
// them.
import {
	GameEventModel,
	LedgerEntryModel,
	type mongoose,
	RebirthModel,
	XpEntryModel,
} from "@hype/db";
import { isObjectIdString } from "@hype/db/lib/text";

import { calculateLevel } from "../../core/level";

type ObjectId = mongoose.Types.ObjectId;

const LEVEL_UP_REASONS = ["game:levelUp", "site:levelUp"];
/** Two levels are never closer than this, so a smaller grant crosses one at most. */
const SMALLEST_JUMP_XP = 1000;

export interface MissedLevel {
	level: number;
	/** Rebirths the player had when they reached it. */
	rebirths: number;
	/** The XP row that crossed it. */
	xpEntryId: ObjectId;
}

interface XpRow {
	_id: ObjectId;
	balanceAfter: number;
	createdAt: Date;
	delta: number;
	refId?: string;
	refType?: string;
	userId: ObjectId;
}

interface RebirthRow {
	at: Date;
	spentXp: number;
	to: number;
	userId: ObjectId;
}

/** One level of one player: a rebirth starts the levels again. */
export const keyOf = (row: Pick<MissedLevel, "level" | "rebirths">) =>
	`${row.rebirths}:${row.level}`;

/** The levels one XP row crossed without a reward: all but the last. */
export function missedLevels(
	row: Pick<XpRow, "_id" | "balanceAfter" | "createdAt" | "delta">,
	rebirths: readonly Pick<RebirthRow, "at" | "spentXp" | "to">[]
): MissedLevel[] {
	const before = rebirths.filter((r) => r.at < row.createdAt);
	const spent = before.reduce((sum, r) => sum + r.spentXp, 0);
	const count = before.reduce((most, r) => Math.max(most, r.to), 0);
	const from = calculateLevel(
		Math.max(0, row.balanceAfter - row.delta - spent)
	);
	const to = calculateLevel(Math.max(0, row.balanceAfter - spent));
	const missed: MissedLevel[] = [];
	for (let level = Math.max(from + 1, 2); level < to; level += 1) {
		missed.push({ level, rebirths: count, xpEntryId: row._id });
	}
	return missed;
}

export const byUser = <T extends { userId: ObjectId }>(rows: readonly T[]) =>
	Map.groupBy(rows, (row) => String(row.userId));

/** The refs whose level-up paid its last level only: a wallet row, and no list of paid levels. */
async function crossingsPaidOnce(
	refs: readonly Pick<XpRow, "refId" | "refType">[]
) {
	const refIds = [...new Set(refs.map((ref) => String(ref.refId)))];
	const [paid, whole] = await Promise.all([
		LedgerEntryModel.find(
			{
				reason: { $in: LEVEL_UP_REASONS },
				refId: { $in: refIds },
				refType: { $in: [...new Set(refs.map((ref) => String(ref.refType)))] },
			},
			{ refId: 1, userId: 1 }
		).lean<{ refId: string; userId: ObjectId }[]>(),
		GameEventModel.find(
			{
				_id: { $in: refIds.filter(isObjectIdString) },
				"extra.levelUpPays": { $exists: true },
			},
			{ _id: 1 }
		).lean<{ _id: ObjectId }[]>(),
	]);
	const done = new Set(whole.map((row) => String(row._id)));
	return new Set(
		paid
			.filter((row) => !done.has(row.refId))
			.map((row) => `${String(row.userId)}:${row.refId}`)
	);
}

/** Every level missed before `until`, per player, paid back or not. */
export async function allMissed(
	until: Date
): Promise<Map<string, MissedLevel[]>> {
	const [rows, rebirths] = await Promise.all([
		XpEntryModel.find(
			{ createdAt: { $lt: until }, delta: { $gt: SMALLEST_JUMP_XP } },
			{
				balanceAfter: 1,
				createdAt: 1,
				delta: 1,
				refId: 1,
				refType: 1,
				userId: 1,
			}
		)
			.sort({ createdAt: 1, _id: 1 })
			.lean<XpRow[]>(),
		RebirthModel.find({}, { at: 1, spentXp: 1, to: 1, userId: 1 }).lean<
			RebirthRow[]
		>(),
	]);
	const rebirthsOf = byUser(rebirths);
	const jumps = rows
		.map((row) => ({
			missed: missedLevels(row, rebirthsOf.get(String(row.userId)) ?? []),
			row,
		}))
		.filter(({ missed, row }) => missed.length > 0 && row.refId);
	const paidOnce = await crossingsPaidOnce(jumps.map(({ row }) => row));
	const players = new Map<string, Map<string, MissedLevel>>();
	for (const { missed, row } of jumps) {
		const userId = String(row.userId);
		if (!paidOnce.has(`${userId}:${row.refId}`)) {
			continue;
		}
		const levels = players.get(userId) ?? new Map<string, MissedLevel>();
		for (const one of missed) {
			levels.set(keyOf(one), one);
		}
		players.set(userId, levels);
	}
	return new Map(
		[...players].map(([userId, levels]) => [userId, [...levels.values()]])
	);
}
