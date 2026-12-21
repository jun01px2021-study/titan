/**
 * Season rank rewards (#753): when a season ends, every player in the final
 * top 100 keeps a rank badge of that season with their exact place, and is
 * paid once by place. The tiers below are the only copy: the server pays from
 * them, the Seasons page and the docs show them. Import free, so a client
 * component can use it.
 *
 * Sizing (Dec 2026): a gem drop is 1 to 6 gems every 3 minutes, a quest pays
 * 100 gems, a level-up $1 to $50 and a chest, 1 gem converts to $0.30. The
 * top 10 get gems and Legendary chests; places 11 to 100 get credits, career
 * XP and chests that step down. The XP is career XP only (profile level): it
 * never counts as season XP, so the winners get no head start in the next
 * season. Per season this pays out 34,000 gems, $12,000 in credits,
 * 2,250,000 XP and 131 chests in total.
 */

/** The places paid: the final top 100 (ties share a place and are all paid). */
export const SEASON_REWARD_TOP = 100;

/**
 * The gem budget of one season: a full top 100 pays at most this many gems.
 * 40,000 gems are $12,000 at the shop rate, the same as the credits paid to
 * places 11 to 100, so neither currency carries the payout. The tiers are
 * checked against it in the tests; raise both together.
 */
export const SEASON_REWARD_GEM_BUDGET = 40_000;

export const SEASON_CHEST_TIERS = [
	"legendary",
	"epic",
	"rare",
	"uncommon",
] as const;
export type SeasonChestTier = (typeof SEASON_CHEST_TIERS)[number];

export interface SeasonRewardTier {
	/** Chests of one tier. */
	chests: { count: number; tier: SeasonChestTier };
	/** Credits in cents. */
	creditsCents: number;
	/** First place of the tier. */
	from: number;
	gems: number;
	/** Short name: "Champion", "Top 3"... */
	name: string;
	/** Last place of the tier (inclusive). */
	to: number;
	/** Career XP (never season XP). */
	xp: number;
}

/** Best first. Every place from 1 to SEASON_REWARD_TOP is in exactly one tier. */
export const SEASON_REWARD_TIERS: readonly SeasonRewardTier[] = [
	{
		chests: { count: 5, tier: "legendary" },
		creditsCents: 0,
		from: 1,
		gems: 10_000,
		name: "Champion",
		to: 1,
		xp: 0,
	},
	{
		chests: { count: 4, tier: "legendary" },
		creditsCents: 0,
		from: 2,
		gems: 6000,
		name: "Runner-up",
		to: 2,
		xp: 0,
	},
	{
		chests: { count: 3, tier: "legendary" },
		creditsCents: 0,
		from: 3,
		gems: 4000,
		name: "Third place",
		to: 3,
		xp: 0,
	},
	{
		chests: { count: 2, tier: "legendary" },
		creditsCents: 0,
		from: 4,
		gems: 2000,
		name: "Top 10",
		to: 10,
		xp: 0,
	},
	{
		chests: { count: 2, tier: "epic" },
		creditsCents: 30_000,
		from: 11,
		gems: 0,
		name: "Top 25",
		to: 25,
		xp: 50_000,
	},
	{
		chests: { count: 1, tier: "epic" },
		creditsCents: 15_000,
		from: 26,
		gems: 0,
		name: "Top 50",
		to: 50,
		xp: 30_000,
	},
	{
		chests: { count: 1, tier: "rare" },
		creditsCents: 7500,
		from: 51,
		gems: 0,
		name: "Top 100",
		to: 100,
		xp: 15_000,
	},
];

/** The tier of a final place, or null outside the top 100. */
export function seasonRewardTier(rank: number): SeasonRewardTier | null {
	if (!Number.isInteger(rank) || rank < 1) {
		return null;
	}
	return (
		SEASON_REWARD_TIERS.find((t) => rank >= t.from && rank <= t.to) ?? null
	);
}

/** "Legendary chest", "2 Epic chests". */
export function chestText(chests: SeasonRewardTier["chests"]): string {
	const name = chests.tier[0]?.toUpperCase() + chests.tier.slice(1);
	return chests.count === 1
		? `1 ${name} chest`
		: `${chests.count} ${name} chests`;
}

const whole = (n: number) => n.toLocaleString("en-US");

/** "a, b and c". */
function listText(parts: string[]): string {
	return parts.length < 2
		? (parts[0] ?? "")
		: `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

/** "10,000 gems and 5 Legendary chests", "$300, 50,000 XP and 2 Epic chests". */
export function seasonRewardText(
	reward: Pick<SeasonRewardTier, "chests" | "creditsCents" | "gems"> & {
		xp?: number;
	}
): string {
	const parts: string[] = [];
	if (reward.gems > 0) {
		parts.push(`${whole(reward.gems)} gems`);
	}
	if (reward.creditsCents > 0) {
		const dollars = reward.creditsCents / 100;
		parts.push(
			`$${Number.isInteger(dollars) ? whole(dollars) : dollars.toFixed(2)}`
		);
	}
	if ((reward.xp ?? 0) > 0) {
		parts.push(`${whole(reward.xp ?? 0)} XP`);
	}
	if (reward.chests.count > 0) {
		parts.push(chestText(reward.chests));
	}
	return listText(parts);
}

/** "#1", "#37". */
export const placeText = (rank: number): string => `#${whole(rank)}`;

/* ---------------------------------- DTOs ---------------------------------- */

/** What one player was paid for one season (one row per season and player). */
export interface SeasonRewardPaid {
	chests: SeasonRewardTier["chests"];
	creditsCents: number;
	gems: number;
	/** ISO time it was paid. */
	paidAt: string;
	/** Career XP. */
	xp: number;
}

/** A season rank badge: a final top 100 place, kept for good. */
export interface SeasonRankDto {
	rank: number;
	reward: SeasonRewardPaid;
	/** The season, for the badge's colours and its name. */
	season: {
		endsAt: string;
		name: string;
		number: number;
		players: number;
		startsAt: string;
	};
}

export type SeasonPayoutStatus = "paid" | "skipped";
/**
 * Why a top 100 place was not paid. `excluded`: staff left the account out of
 * the seasons after the standings were frozen (flagged before the freeze, it
 * has no place at all and the next player moves up).
 */
export type SeasonPayoutSkip = "banned" | "deleted" | "excluded";

/** One row of the admin list of a season's payouts. */
export interface SeasonPayoutRow {
	at: string;
	player: { avatar: string; name: string; steamId: string };
	rank: number;
	reward: Omit<SeasonRewardPaid, "paidAt"> | null;
	skip: SeasonPayoutSkip | null;
	status: SeasonPayoutStatus;
}

/** GET /api/progression/admin/seasons/:number/rewards */
export interface SeasonPayoutsResponse {
	items: SeasonPayoutRow[];
	/**
	 * Set while the season runs: the rows and totals are what the payout would
	 * do if the season froze now (read only, nothing is paid). `chestsReady`:
	 * every chest it pays is in the store.
	 */
	preview: { chestsReady: boolean } | null;
	season: {
		name: string;
		number: number;
		/** ISO time the payout finished, null while it has not run. */
		rewardsPaidAt: string | null;
		status: "active" | "frozen";
	};
	/** Every number paid this season (or that would be, in a preview). */
	totals: {
		chests: number;
		creditsCents: number;
		gems: number;
		paid: number;
		xp: number;
	};
}
