// The live status of the arcade games a player has for themselves (#2044):
// their farm, mine, pond, tower, fort and daily coins. Read with each game's
// own functions, so a card shows what the game's page shows.
import type { ArcadeOverview } from "@hype/contracts/arcade-overview";
import { dailyNumber } from "@hype/contracts/climb-engine";
import { GAME_IDS } from "@hype/contracts/daily-games/types";
import {
	claimStatus,
	dayKey,
	MAX_COINS,
	nextResetAt,
	playedToday,
} from "@hype/contracts/daily-games/week";
import { farmWeek } from "@hype/contracts/farm-catalog";
import {
	FISHING_CATCH_IDS,
	type FishingCatchId,
	fishingCatch,
} from "@hype/contracts/fishing-catches";
import { fortuneBoardState } from "@hype/contracts/fortune-board";
import { FORTUNE_RULES } from "@hype/contracts/fortune-catalog";
import {
	MINE_RULES,
	mineBarPrice,
	mineBarsFor,
} from "@hype/contracts/mine-rules";
import { sleighDay, sleighSeason } from "@hype/contracts/sleigh-season";
import { nextUtcDay } from "@hype/contracts/utc-day";
import { ClimbBestModel, FishingBestModel } from "@hype/db";

import { readAccount } from "../daily-games/account";
import { getFarm } from "../farm/farm";
import { toObjectId } from "../farm/plot";
import { peekAngler } from "../fishing/store";
import { coreOf, peekBoard } from "../fortune/board";
import { fortuneError } from "../fortune/errors";
import { getMine } from "../mine/mine";
import { bestOf, leaderOf } from "../sleigh/board";
import { playerRef, profilesByUserIds } from "../stats/player-ref";
import { type OverviewViewer, shared } from "./overview-part";

type Viewer = OverviewViewer | null;
type Part<Game extends keyof ArcadeOverview> = Promise<
	NonNullable<ArcadeOverview[Game]>
>;

export async function dailyStatus(viewer: Viewer): Part<"daily"> {
	const now = Date.now();
	const today = dayKey(now);
	const account = viewer ? await readAccount({ userId: viewer.id }) : null;
	return {
		me: account && {
			claim: claimStatus(account, today),
			coins: account.coins,
			games: GAME_IDS.length,
			maxCoins: MAX_COINS,
			played: playedToday(account, today).length,
		},
		nextResetAt: new Date(nextResetAt(now)).toISOString(),
	};
}

export async function farmStatus(viewer: Viewer): Part<"farm"> {
	if (!viewer) {
		return { me: null };
	}
	const { crops, dripCap, drips } = await getFarm(viewer.id);
	const needs = crops.flatMap(({ need }) => (need > 0 ? [need] : []));
	return {
		me: {
			dripCap,
			drips,
			growing: needs.length,
			nextNeeds: needs.length > 0 ? Math.min(...needs) : null,
			ready: crops.length - needs.length,
		},
	};
}

/** The Christmas game: only read while it can be played. */
export async function sleighStatus(
	viewer: Viewer,
	now = new Date()
): Part<"sleigh"> {
	const day = sleighDay(now);
	const { closesAt, year } = sleighSeason(now);
	const [leader, mine] = await Promise.all([
		shared(`sleigh:${year}:${day}`, () => leaderOf(year, day)),
		viewer ? bestOf(year, day, viewer.id) : null,
	]);
	return {
		best: leader && {
			name: leader.player.name,
			score: leader.score,
			you: leader.userId === viewer?.id,
		},
		closesAt: closesAt.toISOString(),
		mine,
	};
}

export async function mineStatus(viewer: Viewer): Part<"mine"> {
	if (!viewer) {
		return { me: null };
	}
	const { away, bars, grains, week } = await getMine(viewer.id);
	const centsLeft = Math.max(0, week.capCents - week.paidCents);
	return {
		me: {
			bars,
			barsPerDay: MINE_RULES.barsPerDay,
			grains,
			nextPrice: bars < MINE_RULES.barsPerDay ? mineBarPrice(bars) : null,
			// The last bar of a week pays what is left of its limit.
			ready: Math.min(
				Math.ceil(centsLeft / MINE_RULES.barCents),
				mineBarsFor(bars, grains)
			),
			stopped: away.stopped,
			weekFull: centsLeft === 0,
		},
	};
}

/** The heaviest catch of the week, as on the pond's board. */
const bestCatch = () =>
	shared("fishing", async () => {
		const top = await FishingBestModel.findOne({ week: farmWeek(new Date()) })
			.sort({ grams: -1, reachedAt: 1, _id: 1 })
			.lean<{ catchId: FishingCatchId; grams: number }>();
		return top && { grams: top.grams, name: fishingCatch(top.catchId).name };
	});

export async function fishingStatus(viewer: Viewer): Part<"fishing"> {
	const [best, angler] = await Promise.all([
		bestCatch(),
		viewer ? peekAngler(toObjectId(viewer.id)) : null,
	]);
	return {
		best,
		me: angler && { basket: angler.basket.length, caught: angler.book.length },
		total: FISHING_CATCH_IDS.length,
	};
}

/** Who stands highest on today's tower: the first row of its board. */
const climbLeader = (day: number) =>
	shared(`climb:${day}`, async () => {
		const top = await ClimbBestModel.findOne({ day }, { floor: 1, userId: 1 })
			.sort({ floor: -1, reachedAt: 1, _id: 1 })
			.lean();
		if (!top) {
			return null;
		}
		const id = String(top.userId);
		const [profile] = await profilesByUserIds([id]);
		return profile
			? { floor: top.floor, id, name: playerRef(profile).name }
			: null;
	});

export async function climbStatus(viewer: Viewer): Part<"climb"> {
	const now = new Date();
	const day = dailyNumber(now);
	const [leader, mine] = await Promise.all([
		climbLeader(day),
		viewer
			? ClimbBestModel.findOne(
					{ day, userId: toObjectId(viewer.id) },
					{ floor: 1 }
				).lean()
			: null,
	]);
	return {
		best: mine?.floor ?? null,
		leader: leader && {
			floor: leader.floor,
			name: leader.name,
			you: leader.id === viewer?.id,
		},
		nextAt: nextUtcDay(now).toISOString(),
	};
}

export async function fortuneStatus(viewer: Viewer): Part<"fortune"> {
	if (!viewer) {
		return { me: null };
	}
	const now = new Date();
	const board = await peekBoard(toObjectId(viewer.id), now);
	if (!board) {
		throw fortuneError("PROFILE_NOT_FOUND");
	}
	const { checkIn, spins } = fortuneBoardState(coreOf(board), now.getTime());
	return {
		me: {
			bonusAt: checkIn.nextAt,
			bonusReady: !checkIn.done,
			hits: Math.min(board.hitsUnread, FORTUNE_RULES.hitsKept),
			nextSpinAt:
				spins.nextInSeconds === null
					? null
					: new Date(now.getTime() + spins.nextInSeconds * 1000).toISOString(),
			spins: spins.count,
		},
	};
}
