// The level-up rewards players missed (#1701). Until 23 Dec 2026 a grant that
// crossed several levels paid only the last one. Every XP row keeps the score
// before and after it, so the levels in between are known: this pays each of
// them its own credits and its own chest, by the same rules as a level-up at
// the rebirth count the player had then.
//
// Safe to run twice: each paid level leaves one wallet row (LEVEL_PAYBACK_REASON)
// that names it, and every transaction reads those rows first. Two runs at the
// same time both write the player's wallet, so one of them starts over and
// then finds the rows of the other. The chests, the "new" marker and the one
// notification are written in the same transaction as the credits.
import {
	LEVEL_UP_CENTS,
	rebirthCents,
	rebirthPerks,
} from "@hype/contracts/rebirth-perks";
import {
	LedgerEntryModel,
	type mongoose,
	ProfileModel,
	StoreItemModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import { credit, formatCredits } from "@hype/db/lib/wallet";

import { notify } from "../../core/notifications";
import { grantItems } from "../../inventory";
import { itemRefs, recordFound } from "../../inventory/found/record";
import type { FoundRef } from "../../inventory/found/types";
import {
	CHEST_ITEM_IDS,
	type ChestRarity,
	chestCounts,
	levelUpPays,
} from "./levelup";
import { allMissed, byUser, keyOf, type MissedLevel } from "./levelup-missed";

type ObjectId = mongoose.Types.ObjectId;

/** The wallet reason of a level paid late. */
export const LEVEL_PAYBACK_REASON = "levelup.payback";
/** The machine type of the notification. */
export const LEVEL_PAYBACK_NOTICE = "progression.levels.payback";

/** Levels paid in one transaction. */
const LEVELS_PER_TX = 50;
/** Ranges a notification lists before it only names the first and last level. */
const MAX_RANGES = 5;

interface PaybackRow {
	delta: number;
	meta: { chest: ChestRarity; level: number; rebirths: number };
	userId: ObjectId;
}

/** The levels paid back before, of one player or of everyone. */
const paidBack = (userId?: string, session?: mongoose.ClientSession) =>
	LedgerEntryModel.find(
		{ reason: LEVEL_PAYBACK_REASON, ...(userId ? { userId } : {}) },
		{ delta: 1, meta: 1, userId: 1 },
		{ session }
	).lean<PaybackRow[]>();

/** "12 to 15 and 20"; only the first and last of a long list. */
export function levelRanges(levels: readonly number[]): string {
	const sorted = [...new Set(levels)].sort((a, b) => a - b);
	const ranges: [number, number][] = [];
	for (const level of sorted) {
		const last = ranges.at(-1);
		if (last && last[1] === level - 1) {
			last[1] = level;
		} else {
			ranges.push([level, level]);
		}
	}
	if (ranges.length > MAX_RANGES) {
		return `${sorted[0]} to ${sorted.at(-1)}, ${levels.length} in all`;
	}
	const texts = ranges.map(([a, b]) => (a === b ? `${a}` : `${a} to ${b}`));
	const end = texts.pop() ?? "";
	return texts.length > 0 ? `${texts.join(", ")} and ${end}` : end;
}

/** The one message of a player, from every level paid back to them. */
export function paybackMessage(
	rows: readonly Pick<PaybackRow, "delta" | "meta">[]
): string {
	const cents = rows.reduce((sum, row) => sum + row.delta, 0);
	const chests = chestCounts(rows.map((row) => row.meta))
		.map(({ qty, rarity }) => `${qty} ${rarity}`)
		.join(", ");
	const one = rows.length === 1;
	return `When you gained several levels at once, only the last one paid its reward. The ${one ? "level" : "levels"} you missed (${levelRanges(rows.map((row) => row.meta.level))}) ${one ? "is" : "are"} paid now: $${formatCredits(cents)} in credits and ${rows.length} ${one ? "chest" : "chests"} (${chests}).`;
}

export type ChestIds = ReadonlyMap<ChestRarity, ObjectId>;

/** The store item of every chest rarity. */
export async function chestItems(): Promise<ChestIds> {
	const rarities = Object.keys(CHEST_ITEM_IDS) as ChestRarity[];
	const rows = await StoreItemModel.find(
		{ legacyId: { $in: rarities.map((rarity) => CHEST_ITEM_IDS[rarity]) } },
		{ legacyId: 1 }
	).lean<{ _id: ObjectId; legacyId: number }[]>();
	const items = new Map<ChestRarity, ObjectId>();
	for (const rarity of rarities) {
		const row = rows.find((r) => r.legacyId === CHEST_ITEM_IDS[rarity]);
		if (!row) {
			throw new Error(`No item for a ${rarity} chest`);
		}
		items.set(rarity, row._id);
	}
	return items;
}

interface Player {
	missed: readonly MissedLevel[];
	steamId: string;
	userId: string;
}

interface PaidPart {
	cents: number;
	levels: number;
	notified: boolean;
}

/** Pay some levels of one player; those a run paid before are left out. */
const payPart = (
	player: Player,
	part: readonly MissedLevel[],
	chests: ChestIds
): Promise<PaidPart> =>
	withTransaction(async (session) => {
		const { steamId, userId } = player;
		const done = new Set(
			(await paidBack(userId, session)).map((row) => keyOf(row.meta))
		);
		const due = part.filter((one) => !done.has(keyOf(one)));
		if (due.length === 0) {
			return { cents: 0, levels: 0, notified: false };
		}
		let cents = 0;
		const won = new Map<string, { id: ObjectId; list: ChestRarity[] }>();
		for (const { level, rebirths, xpEntryId } of due) {
			const [pay] = levelUpPays(level - 1, level, rebirthPerks(rebirths));
			if (!pay) {
				continue;
			}
			const amount = rebirthCents(pay.cents, rebirths, "levelUp");
			// biome-ignore lint/performance/noAwaitInLoops: one wallet row per level, in one transaction
			await credit(userId, "credits", amount, {
				meta: { chest: pay.chest, level, rebirths },
				reason: LEVEL_PAYBACK_REASON,
				ref: { id: xpEntryId, type: "XpEntry" },
				session,
			});
			cents += amount;
			const crossing = won.get(String(xpEntryId)) ?? {
				id: xpEntryId,
				list: [],
			};
			crossing.list.push(pay.chest);
			won.set(String(xpEntryId), crossing);
		}
		const refs: FoundRef[] = [];
		for (const { id, list } of won.values()) {
			for (const { qty, rarity } of chestCounts(
				list.map((chest) => ({ chest }))
			)) {
				const itemId = chests.get(rarity);
				if (!itemId) {
					throw new Error(`No item for a ${rarity} chest`);
				}
				// biome-ignore lint/performance/noAwaitInLoops: one transaction, one write at a time
				const ids = await grantItems(
					{ steamId, userId },
					itemId,
					qty,
					session,
					{
						cause: {
							activity: "level-up",
							feed: false,
							origin: "reward",
							ref: { id: String(id), type: "XpEntry" },
						},
					}
				);
				refs.push(...itemRefs(ids, itemId));
			}
		}
		// New in the inventory, on the site and in game. The notification is
		// ours: one for everything, with the last levels.
		await recordFound(
			{
				method: "reward",
				recipients: [{ refs, steamId, userId }],
				silent: true,
			},
			session
		);
		const rows = await paidBack(userId, session);
		const paid = new Set(rows.map((row) => keyOf(row.meta)));
		const notified = player.missed.every((one) => paid.has(keyOf(one)));
		if (notified) {
			await notify(
				{
					category: "items",
					href: "/inventory",
					message: paybackMessage(rows),
					payload: { levels: rows.length },
					recipientId: userId,
					title: "Your missed level-up rewards",
					type: LEVEL_PAYBACK_NOTICE,
				},
				session
			);
		}
		return { cents, levels: due.length, notified };
	});

export interface LevelPaybackResult {
	/** Credits (cents): paid by this run, or the average it would pay. */
	cents: number;
	/** Players a run could not pay (nothing of the failed part is kept). */
	failed: number;
	levels: number;
	/** Missed levels a run paid before. */
	levelsPaidBefore: number;
	/** Left out: no profile any more. */
	noProfile: number;
	notified: number;
	players: number;
	/** Left out by `skip`. */
	skipped: number;
}

/** What `levels` pay on average, in cents. */
export const averageCents = (
	levels: readonly Pick<MissedLevel, "rebirths">[]
): number =>
	levels.reduce((sum, { rebirths }) => {
		const { levelUpMinCents } = rebirthPerks(rebirths);
		const middle = Math.round((levelUpMinCents + LEVEL_UP_CENTS.max) / 2);
		return sum + rebirthCents(middle, rebirths, "levelUp");
	}, 0);

interface Due {
	levels: readonly MissedLevel[];
	player: Player;
}

type LeftOut = Pick<
	LevelPaybackResult,
	"levelsPaidBefore" | "noProfile" | "skipped"
>;

/** Who still gets what, and how many are left out. */
async function duePlayers(
	until: Date,
	skip: readonly string[]
): Promise<{ due: Due[]; leftOut: LeftOut }> {
	const [missed, before] = await Promise.all([allMissed(until), paidBack()]);
	const beforeOf = byUser(before);
	const profiles = await ProfileModel.find(
		{ userId: { $in: [...missed.keys()] } },
		{ steamId: 1, userId: 1 }
	).lean<{ steamId: string; userId: ObjectId }[]>();
	const steamIdOf = new Map(profiles.map((p) => [String(p.userId), p.steamId]));
	const leftOut: LeftOut = { levelsPaidBefore: 0, noProfile: 0, skipped: 0 };
	const due: Due[] = [];
	for (const [userId, all] of missed) {
		const steamId = steamIdOf.get(userId);
		const paid = new Set(
			(beforeOf.get(userId) ?? []).map((row) => keyOf(row.meta))
		);
		const levels = all.filter((one) => !paid.has(keyOf(one)));
		leftOut.levelsPaidBefore += all.length - levels.length;
		if (levels.length === 0) {
			continue;
		}
		if (skip.includes(userId)) {
			leftOut.skipped += 1;
		} else if (steamId) {
			due.push({ levels, player: { missed: all, steamId, userId } });
		} else {
			leftOut.noProfile += 1;
		}
	}
	return { due, leftOut };
}

/** Pay everything one player is due, a transaction per LEVELS_PER_TX levels. */
async function payPlayer(
	{ levels, player }: Due,
	chests: ChestIds
): Promise<PaidPart> {
	const total: PaidPart = { cents: 0, levels: 0, notified: false };
	for (let at = 0; at < levels.length; at += LEVELS_PER_TX) {
		// biome-ignore lint/performance/noAwaitInLoops: one small transaction at a time keeps the load on the database small
		const part = await payPart(
			player,
			levels.slice(at, at + LEVELS_PER_TX),
			chests
		);
		total.cents += part.cents;
		total.levels += part.levels;
		total.notified ||= part.notified;
	}
	return total;
}

/**
 * Count (`write: false`) or pay the levels missed before `until`. A write
 * stops before the first payment when the average total is above `maxCents`.
 */
export async function payMissedLevels({
	maxCents,
	skip = [],
	until,
	write,
}: {
	maxCents: number;
	/** User ids left out. */
	skip?: readonly string[];
	until: Date;
	write: boolean;
}): Promise<LevelPaybackResult> {
	const { due, leftOut } = await duePlayers(until, skip);
	const average = averageCents(due.flatMap(({ levels }) => levels));
	if (!write) {
		return {
			...leftOut,
			cents: average,
			failed: 0,
			levels: due.reduce((sum, { levels }) => sum + levels.length, 0),
			notified: 0,
			players: due.length,
		};
	}
	if (average > maxCents) {
		throw new Error(
			`The total is about $${formatCredits(average)}, above the limit of $${formatCredits(maxCents)}: nothing was paid`
		);
	}
	const chests = await chestItems();
	const result: LevelPaybackResult = {
		...leftOut,
		cents: 0,
		failed: 0,
		levels: 0,
		notified: 0,
		players: 0,
	};
	for (const one of due) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: one player at a time keeps the load on the database small
			const paid = await payPlayer(one, chests);
			result.cents += paid.cents;
			result.levels += paid.levels;
			result.notified += paid.notified ? 1 : 0;
			result.players += paid.levels > 0 ? 1 : 0;
		} catch (error) {
			result.failed += 1;
			console.error(
				`  one player failed: ${error instanceof Error ? error.message : "unknown error"}`
			);
		}
	}
	return result;
}
