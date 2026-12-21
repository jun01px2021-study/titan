// Legend badges (#870). Everyone who helped defeat a legend gets that
// legend's badge (one per slot); the tier comes from how many of its defeats
// they took part in and their best place (@hype/contracts/legends-badges).
// A defeat is either:
// - the season pool emptied: everyone with damage on that board, ranked;
// - its robot killed on a game server: everyone on that robot's loot list
//   (present, over the damage floor, legends_loot moment "robot") and whoever
//   landed the kill (ledger kind `legendKill`). Loot rows stop at the daily
//   drop cap, so a player counts max(robot loot rows, kills landed), never
//   both for the same robot.
// The fold starts a grant when a legend falls (startLegendBadges); the
// `legends-badges` job grants every legend again, which is the backfill for
// defeats before badges, the robot kills, and the retry. A grant recomputes
// each row from the ledger and loot and upserts it, so it is safe to run any
// number of times, also at once.
import {
	type LegendBadge,
	legendBadgeTier,
} from "@hype/contracts/legends-badges";
import {
	LegendBadgeModel,
	LegendBossModel,
	LegendLedgerModel,
	LegendLootModel,
	type mongoose,
} from "@hype/db";

import { logGameError } from "../game/core/log";

type Id = mongoose.Types.ObjectId;

/** One beaten legend's board: damage per player. */
export interface BeatenBoard {
	beatenAt: Date;
	players: { damage: number; steamId: string }[];
}

export interface BadgeGrant {
	bestRank: number | null;
	defeats: number;
	lastBeatenAt: Date;
	steamId: string;
	tier: number;
}

/** Ranks by damage, most first; ties share a rank (pure). */
function ranksOf(players: BeatenBoard["players"]): Map<string, number> {
	const sorted = players
		.filter((p) => p.damage > 0)
		.sort((a, b) => b.damage - a.damage);
	const out = new Map<string, number>();
	let rank = 0;
	let last = Number.NaN;
	sorted.forEach((p, i) => {
		if (p.damage !== last) {
			rank = i + 1;
			last = p.damage;
		}
		out.set(p.steamId, rank);
	});
	return out;
}

/** A player's part in one legend's robot kills on game servers. */
export interface RobotHelp {
	/** Robots of the legend they helped kill. */
	kills: number;
	/** The newest of those kills. */
	lastAt: Date;
	steamId: string;
}

/** Robot kills per player from loot rows and kills landed (pure). */
export function robotHelp(
	loot: readonly { count: number; lastAt: Date; steamId: string }[],
	landed: readonly { count: number; lastAt: Date; steamId: string }[]
): RobotHelp[] {
	const by = new Map<string, RobotHelp>();
	for (const row of [...loot, ...landed]) {
		if (row.count <= 0) {
			continue;
		}
		const h = by.get(row.steamId);
		if (h) {
			h.kills = Math.max(h.kills, row.count);
			if (row.lastAt > h.lastAt) {
				h.lastAt = row.lastAt;
			}
		} else {
			by.set(row.steamId, {
				kills: row.count,
				lastAt: row.lastAt,
				steamId: row.steamId,
			});
		}
	}
	return [...by.values()];
}

/**
 * The badge of each player over the beaten boards and robot kills of one
 * legend (pure). Robot kills add defeats but no place: a robot's own ranks
 * are among a handful of players, so only a season board place counts.
 */
export function legendBadgeGrants(
	boards: readonly BeatenBoard[],
	robots: readonly RobotHelp[] = []
): BadgeGrant[] {
	const by = new Map<string, BadgeGrant>();
	for (const r of robots) {
		by.set(r.steamId, {
			bestRank: null,
			defeats: r.kills,
			lastBeatenAt: r.lastAt,
			steamId: r.steamId,
			tier: 0,
		});
	}
	for (const board of boards) {
		for (const [steamId, rank] of ranksOf(board.players)) {
			const g = by.get(steamId) ?? {
				bestRank: null,
				defeats: 0,
				lastBeatenAt: board.beatenAt,
				steamId,
				tier: 0,
			};
			g.defeats += 1;
			g.bestRank = g.bestRank === null ? rank : Math.min(g.bestRank, rank);
			if (board.beatenAt > g.lastBeatenAt) {
				g.lastBeatenAt = board.beatenAt;
			}
			by.set(steamId, g);
		}
	}
	return [...by.values()].map((g) => ({
		...g,
		tier: legendBadgeTier(g.defeats, g.bestRank),
	}));
}

async function boardOf(bossId: Id): Promise<BeatenBoard["players"]> {
	const rows = await LegendLedgerModel.aggregate<{
		_id: string;
		damage: number;
	}>([
		{ $match: { bossId, steamId: { $ne: null } } },
		{ $group: { _id: "$steamId", damage: { $sum: "$amount" } } },
	]).allowDiskUse(true);
	return rows.map((r) => ({ damage: r.damage, steamId: r._id }));
}

interface HelpRow {
	_id: string;
	count: number;
	lastAt: Date;
}

const asHelp = (rows: HelpRow[]) =>
	rows.map((r) => ({ count: r.count, lastAt: r.lastAt, steamId: r._id }));

/** Robot kills of these bosses (one legend's seasons) per player. */
async function robotHelpOf(bossIds: Id[]): Promise<RobotHelp[]> {
	const [loot, landed] = await Promise.all([
		LegendLootModel.aggregate<HelpRow>([
			{ $match: { bossId: { $in: bossIds }, moment: "robot" } },
			{
				$group: {
					_id: "$steamId",
					count: { $sum: 1 },
					lastAt: { $max: "$createdAt" },
				},
			},
		]),
		LegendLedgerModel.aggregate<HelpRow>([
			{
				$match: {
					bossId: { $in: bossIds },
					kind: "legendKill",
					steamId: { $ne: null },
				},
			},
			{
				$group: {
					_id: "$steamId",
					count: { $sum: { $max: ["$units", 1] } },
					lastAt: { $max: "$minute" },
				},
			},
		]),
	]);
	return robotHelp(asHelp(loot), asHelp(landed));
}

/** Grants (or updates) the badges of the legend in `slot`; returns the count. */
export async function grantLegendBadges(
	slot: number,
	now: Date = new Date()
): Promise<number> {
	const bosses = await LegendBossModel.find(
		{ slot },
		{ beatenAt: 1, name: 1, season: 1 }
	)
		.sort({ season: -1 })
		.lean<{ _id: Id; beatenAt: Date | null; name: string }[]>();
	if (bosses.length === 0) {
		return 0;
	}
	const beaten = bosses.filter(
		(b): b is typeof b & { beatenAt: Date } => b.beatenAt !== null
	);
	const [boards, robots] = await Promise.all([
		Promise.all(
			beaten.map(async (b) => ({
				beatenAt: b.beatenAt,
				players: await boardOf(b._id),
			}))
		),
		robotHelpOf(bosses.map((b) => b._id)),
	]);
	const grants = legendBadgeGrants(boards, robots);
	if (grants.length === 0) {
		return 0;
	}
	const name = bosses[0]?.name ?? "";
	await LegendBadgeModel.bulkWrite(
		grants.map((g) => ({
			updateOne: {
				filter: { slot, steamId: g.steamId },
				update: {
					$set: {
						bestRank: g.bestRank,
						defeats: g.defeats,
						lastBeatenAt: g.lastBeatenAt,
						name,
						tier: g.tier,
					},
					$setOnInsert: { grantedAt: now },
				},
				upsert: true,
			},
		})),
		{ ordered: false }
	);
	return grants.length;
}

/** Every legend's badges again: the backfill, robot kills and the retry. */
export async function grantAllLegendBadges(
	now: Date = new Date()
): Promise<{ badges: number; legends: number }> {
	const slots = (await LegendBossModel.distinct("slot")) as number[];
	let badges = 0;
	for (const slot of slots) {
		// biome-ignore lint/performance/noAwaitInLoops: one legend at a time
		badges += await grantLegendBadges(slot, now);
	}
	return { badges, legends: slots.length };
}

/** After a final blow: grant without holding up the fold. */
export function startLegendBadges(bossId: Id | string): void {
	LegendBossModel.findById(bossId, { slot: 1 })
		.lean<{ slot: number }>()
		.then((boss) => (boss ? grantLegendBadges(boss.slot) : 0))
		.catch((error: unknown) => {
			logGameError("[legends] badges after the final blow failed", error);
		});
}

/** A player's legend badges, by slot. */
export async function legendBadgesOf(steamId: string): Promise<LegendBadge[]> {
	const rows = await LegendBadgeModel.find({ steamId }).sort({ slot: 1 }).lean<
		{
			bestRank: number | null;
			defeats: number;
			grantedAt: Date;
			lastBeatenAt: Date;
			name: string;
			slot: number;
			tier: number;
		}[]
	>();
	return rows.map((r) => ({
		bestRank: r.bestRank ?? null,
		defeats: r.defeats,
		grantedAt: r.grantedAt.toISOString(),
		lastBeatenAt: r.lastBeatenAt.toISOString(),
		name: r.name,
		slot: r.slot,
		tier: Math.min(2, Math.max(0, r.tier)),
	}));
}
