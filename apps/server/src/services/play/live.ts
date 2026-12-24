// The Play page's live feed (#892): the awake legend, today's daily raid, the
// community goal and the limited campaign (#1684) in one read, for the "Live now" cards on titan.tf and
// in the launcher (contract: packages/contracts/src/play-live.ts). Each part
// is null while its event is not running.
import type { CommunityWeek } from "@hype/contracts/challenges";
import {
	COMMUNITY_GOAL_REWARD,
	communityGoalText,
	communityMultiplier,
	communityMultiplierText,
	communityPlaceReward,
	communityTopText,
} from "@hype/contracts/community-rewards";
import type { RaidItem } from "@hype/contracts/events";
import {
	type LegendsHunt,
	type LegendsMe,
	legendOfSlot,
	rotationNextTurn,
	rotationTurnAt,
	targetLegend,
} from "@hype/contracts/legends-hunt";
import type {
	PlayLive,
	PlayLiveMe,
	PlayLiveNext,
	PlayLiveRewardItem,
} from "@hype/contracts/play-live";
import {
	COMMUNITY_CHALLENGE_REWARD_ITEM_LEGACY_ID,
	type mongoose,
	StoreItemModel,
} from "@hype/db";

import { communityPartOf, currentCommunityWeek } from "../challenges/community";
import { currentRaid } from "../events/reports";
import { daySlot } from "../events/schedule";
import { toItemDefView } from "../inventory/catalog";
import { publicHunt, viewerLegends } from "../legends/read";
import { getServerViews } from "../servers/live";
import { readCampaign } from "./campaign-part";

const DAY_MS = 86_400_000;
/** Daily raids start at 00:01 UTC (the daily raid job). */
const RAID_START_MS = 60_000;
/** Raid servers pay double gems and XP. */
export const RAID_MULTIPLIER = 2;
/** The goal's reward at x1 (store item 2518, services/challenges/community.ts). */
export const GOAL_REWARD = COMMUNITY_GOAL_REWARD;
/** One build of the public feed serves every reader for this long. */
const MEMO_MS = 10_000;

/** When a raid ends: the next one starts at 00:01 UTC the day after. */
export function raidEndsAt(raid: Pick<RaidItem, "day">): Date {
	return new Date(Date.parse(`${raid.day}T00:00:00Z`) + DAY_MS + RAID_START_MS);
}

/**
 * The legend part: the target of the rotation's turn (#871) while it is
 * awake, and the next turn's legend with the time it takes over (`wakesAt`).
 */
export function legendPart(
	hunt: LegendsHunt | null,
	now: Date
): Pick<PlayLive, "legend" | "next"> {
	if (!hunt?.open) {
		return { legend: null, next: null };
	}
	const legend = targetLegend(hunt.legends, now);
	const running = rotationTurnAt(now, hunt.legends);
	const turn = rotationNextTurn(running, hunt.legends);
	const after = legendOfSlot(hunt.legends, turn.slot);
	const next: PlayLiveNext | null =
		after?.status === "awake"
			? {
					name: after.name,
					numeral: after.numeral,
					wakesAt: turn.startsAt.toISOString(),
				}
			: null;
	return { legend, next };
}

/** Today's raid only: a raid of an earlier day (the job missed) is over. */
export function raidPart(
	raid: RaidItem | null,
	servers: number,
	now: Date
): PlayLive["raid"] {
	if (!raid || raid.day !== daySlot(now)) {
		return null;
	}
	const endsAt = raidEndsAt(raid);
	if (Number.isNaN(endsAt.getTime()) || endsAt.getTime() <= now.getTime()) {
		return null;
	}
	return {
		...raid,
		endsAt: endsAt.toISOString(),
		multiplier: RAID_MULTIPLIER,
		servers,
	};
}

/**
 * The goal while it runs: active, or met and in Overtime (#1970), and not past
 * its end, with its reward as the catalog item when there is one (#1113).
 */
export function goalPart(
	week: CommunityWeek | null,
	now: Date,
	rewardItem: PlayLiveRewardItem | null = null
): PlayLive["goal"] {
	if (!week || (week.status !== "active" && !week.overtime)) {
		return null;
	}
	const ends = Date.parse(week.expiresAt);
	if (Number.isFinite(ends) && ends <= now.getTime()) {
		return null;
	}
	const multiplier = communityMultiplier(week.rewardMultiplier);
	const extra = communityMultiplierText(multiplier);
	const top = communityTopText(multiplier);
	return {
		...week,
		reward: extra ? communityGoalText(multiplier) : GOAL_REWARD,
		...(rewardItem ? { rewardItem } : {}),
		// The launcher shows the item's name for `reward`, so a multiplied reward
		// is said here too.
		...(week.rewardsByPlace
			? {
					rewardTop: extra
						? `${extra} this week: everyone who helps gets ${communityGoalText(multiplier)}. ${top}`
						: top,
				}
			: {}),
	};
}

/**
 * The goal's reward item (store item 2518) for the cards' item tile; null
 * when the catalog lacks it or the read fails, so the card keeps its name.
 */
async function readRewardItem(): Promise<PlayLiveRewardItem | null> {
	try {
		const doc = await StoreItemModel.findOne({
			legacyId: COMMUNITY_CHALLENGE_REWARD_ITEM_LEGACY_ID,
		}).lean();
		if (!doc) {
			return null;
		}
		const view = toItemDefView(doc);
		return {
			description: view.description,
			image: view.image,
			itemId: view.itemId,
			name: view.name,
			quality: view.quality,
			type: view.type,
		};
	} catch {
		return null;
	}
}

async function readRaid(): Promise<{
	raid: RaidItem | null;
	servers: number;
}> {
	const doc = await currentRaid();
	if (!doc?.gamemode) {
		return { raid: null, servers: 0 };
	}
	const { views } = await getServerViews(Date.now(), false);
	return {
		raid: {
			day: doc.day,
			gamemode: doc.gamemode,
			id: String(doc._id),
			startedAt: doc.startedAt.toISOString(),
		},
		servers: views.filter((v) => v.live && v.dailyRaid).length,
	};
}

async function buildPlayLive(now: Date): Promise<PlayLive> {
	const [hunt, raid, week, rewardItem, campaign] = await Promise.all([
		publicHunt(now),
		readRaid(),
		currentCommunityWeek(now),
		readRewardItem(),
		// The other cards stay when it cannot be read.
		readCampaign(now).catch(() => null),
	]);
	return {
		...legendPart(hunt, now),
		campaign,
		goal: goalPart(week, now, rewardItem),
		raid: raidPart(raid.raid, raid.servers, now),
	};
}

let memo: { at: number; feed: Promise<PlayLive> } | null = null;

/** `GET /api/play/live`: built at most once every 10 s for everyone. */
export function playLive(now = new Date()): Promise<PlayLive> {
	if (memo && now.getTime() - memo.at < MEMO_MS) {
		return memo.feed;
	}
	const feed = buildPlayLive(now);
	memo = { at: now.getTime(), feed };
	// A failed build is not kept: the next reader tries again.
	feed.catch(() => {
		if (memo?.feed === feed) {
			memo = null;
		}
	});
	return feed;
}

/** The viewer's own part, from the legend board and the goal's points. */
export function mePart(
	feed: Pick<PlayLive, "goal" | "legend">,
	legends: LegendsMe | null,
	goal: {
		overtimePoints?: number;
		points: number;
		rank: number | null;
	} | null
): PlayLiveMe {
	const slot = feed.legend?.slot;
	const mine =
		slot === undefined
			? undefined
			: legends?.legends.find((row) => row.slot === slot);
	const goalRank = feed.goal ? (goal?.rank ?? null) : null;
	const goalReward = feed.goal?.rewardsByPlace
		? communityPlaceReward(
				goalRank,
				communityMultiplier(feed.goal.rewardMultiplier)
			)
		: null;
	return {
		...(feed.goal?.overtime
			? { goalOvertimePoints: goal?.overtimePoints ?? 0 }
			: {}),
		goalPoints: feed.goal ? Math.max(0, goal?.points ?? 0) : 0,
		goalRank,
		...(goalReward ? { goalReward } : {}),
		legendDamage: Math.max(0, mine?.damage ?? 0),
		legendRank: mine?.rank ?? null,
	};
}

/** `GET /api/play/live/me`: the signed-in viewer's part in each. */
export async function playLiveMe(viewer: {
	steamId: string;
	userId: mongoose.Types.ObjectId;
}): Promise<PlayLiveMe> {
	const feed = await playLive();
	const [legends, goal] = await Promise.all([
		feed.legend ? viewerLegends(viewer) : null,
		feed.goal ? communityPartOf(feed.goal.id, viewer.steamId) : null,
	]);
	return mePart(feed, legends, goal);
}
