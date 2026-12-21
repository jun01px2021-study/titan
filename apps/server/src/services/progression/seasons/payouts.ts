// Reads of the season rewards (#753, paid by ./rewards.ts): a player's rank
// badges (one per paid top 100 place, for the profile and the season page)
// and the admin list of who was paid for a season (while it runs: who would
// be, from ./payout-preview.ts).
import type {
	SeasonPayoutRow,
	SeasonPayoutSkip,
	SeasonPayoutStatus,
	SeasonPayoutsResponse,
	SeasonRankDto,
	SeasonRewardTier,
} from "@hype/contracts/season-rewards";
import { seasonRewardTier } from "@hype/contracts/season-rewards";
import {
	type mongoose,
	ProfileModel,
	SeasonModel,
	SeasonRewardModel,
} from "@hype/db";

import { seasonPayoutPreview } from "./payout-preview";

/** A player keeps every badge, the profile shows the newest ones. */
export const RANK_BADGES_SHOWN = 12;

interface RewardRow {
	_id: mongoose.Types.ObjectId;
	chests?: { count?: number; tier?: string } | null;
	createdAt: Date;
	creditsCents?: number;
	gems?: number;
	rank: number;
	season: number;
	skip?: SeasonPayoutSkip | null;
	status: SeasonPayoutStatus;
	steamId: string;
	xp?: number;
}

interface SeasonRow {
	endsAt: Date;
	name: string;
	number: number;
	players?: number;
	rewardsPaidAt?: Date | null;
	startsAt: Date;
	status: "active" | "frozen";
}

const chestsOf = (row: RewardRow): SeasonRewardTier["chests"] => ({
	count: row.chests?.count ?? 0,
	tier: (row.chests?.tier ?? "uncommon") as SeasonRewardTier["chests"]["tier"],
});

/** A player's paid season places, newest season first. */
export async function seasonRanksOf(steamId: string): Promise<SeasonRankDto[]> {
	const rows = await SeasonRewardModel.find({ status: "paid", steamId })
		.sort({ season: -1 })
		.limit(RANK_BADGES_SHOWN)
		.lean<RewardRow[]>()
		.exec();
	if (rows.length === 0) {
		return [];
	}
	const seasons = await SeasonModel.find(
		{ number: { $in: rows.map((r) => r.season) } },
		{ endsAt: 1, name: 1, number: 1, players: 1, startsAt: 1 }
	)
		.lean<SeasonRow[]>()
		.exec();
	const byNumber = new Map(seasons.map((s) => [s.number, s]));
	return rows.flatMap((row) => {
		const season = byNumber.get(row.season);
		if (!season) {
			return [];
		}
		return [
			{
				rank: row.rank,
				reward: {
					chests: chestsOf(row),
					creditsCents: row.creditsCents ?? 0,
					gems: row.gems ?? 0,
					paidAt: row.createdAt.toISOString(),
					xp: row.xp ?? 0,
				},
				season: {
					endsAt: season.endsAt.toISOString(),
					name: season.name,
					number: season.number,
					players: season.players ?? 0,
					startsAt: season.startsAt.toISOString(),
				},
			},
		];
	});
}

/** The paid and skipped rows of a frozen season, best place first. */
async function rewardRows(number: number): Promise<RewardRow[]> {
	return await SeasonRewardModel.find({ season: number })
		.sort({ rank: 1, _id: 1 })
		.lean<RewardRow[]>()
		.exec();
}

/** What the payout would write for a running season if it froze `now`. */
async function previewRows(
	number: number,
	now: Date
): Promise<{ chestsReady: boolean; rows: RewardRow[] }> {
	const { chestsReady, places } = await seasonPayoutPreview(number, now);
	const rows = places.map((p): RewardRow => {
		const tier = p.skip ? null : seasonRewardTier(p.rank);
		return {
			_id: p.userId,
			chests: tier?.chests ?? null,
			createdAt: now,
			creditsCents: tier?.creditsCents ?? 0,
			gems: tier?.gems ?? 0,
			rank: p.rank,
			season: number,
			skip: p.skip,
			status: tier ? "paid" : "skipped",
			steamId: p.steamId,
			xp: tier?.xp ?? 0,
		};
	});
	return { chestsReady, rows };
}

/**
 * Every top 100 place of a season and what was paid, best place first
 * (admin). While the season runs: what would be paid if it froze now.
 */
export async function seasonPayouts(
	number: number,
	now = new Date()
): Promise<SeasonPayoutsResponse | null> {
	const season = await SeasonModel.findOne({ number }).lean<SeasonRow>().exec();
	if (!season) {
		return null;
	}
	const preview =
		season.status === "active" ? await previewRows(number, now) : null;
	const rows = preview ? preview.rows : await rewardRows(number);
	const found = await ProfileModel.find(
		{ steamId: { $in: rows.map((r) => r.steamId) } },
		{ avatar: 1, name: 1, steamId: 1 }
	)
		.lean<{ avatar?: string; name?: string; steamId: string }[]>()
		.exec();
	const profiles = new Map(found.map((p) => [p.steamId, p]));
	const totals = { chests: 0, creditsCents: 0, gems: 0, paid: 0, xp: 0 };
	const items = rows.map((row): SeasonPayoutRow => {
		const paid = row.status === "paid";
		if (paid) {
			totals.paid += 1;
			totals.gems += row.gems ?? 0;
			totals.creditsCents += row.creditsCents ?? 0;
			totals.chests += row.chests?.count ?? 0;
			totals.xp += row.xp ?? 0;
		}
		const p = profiles.get(row.steamId);
		return {
			at: row.createdAt.toISOString(),
			player: {
				avatar: p?.avatar ?? "",
				name: p?.name || row.steamId,
				steamId: row.steamId,
			},
			rank: row.rank,
			reward: paid
				? {
						chests: chestsOf(row),
						creditsCents: row.creditsCents ?? 0,
						gems: row.gems ?? 0,
						xp: row.xp ?? 0,
					}
				: null,
			skip: row.skip ?? null,
			status: row.status,
		};
	});
	return {
		items,
		preview: preview ? { chestsReady: preview.chestsReady } : null,
		season: {
			name: season.name,
			number: season.number,
			rewardsPaidAt: season.rewardsPaidAt?.toISOString() ?? null,
			status: season.status,
		},
		totals,
	};
}
