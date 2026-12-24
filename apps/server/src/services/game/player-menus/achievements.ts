// `!achievements` (titantf/titan#1954): the coins of the profile's Achievements
// tab. How many are struck, the ones closest to the next coin, then the struck
// ones and all of them by group. Only shows: a coin follows its number.
import {
	ACHIEVEMENT_GROUPS,
	type AchievementNumbers,
	type AchievementState,
	achievementStates,
	bestCoins,
	COIN_METALS,
	COIN_TOTAL,
	coinCount,
	taskText,
} from "@hype/contracts/achievements";
import { compactNumber, fullNumber } from "@hype/contracts/number-format";

import { notFound } from "../../../lib/http";
import { activityCounts } from "../../social/activity-score";
import { playtimeOf } from "../../social/profile-analysis";
import { buildStats } from "../../social/profile-career";
import { casinoStats } from "../../social/profile-extras";
import {
	loadProfileDoc,
	PROFILE_AGGREGATES_TTL_MS,
} from "../../social/profiles";
import { cached, clearCache } from "../../stats/cache";
import { contractRunsOf } from "../../stats/contracts-done";
import type { MenuPlayer, MenuRow, MenuScreen, PlayerMenu } from "./types";

const TITLE = "Achievements";
/** With the two rows below them and the website row, one page of a menu. */
const CLOSEST = 4;
const STRUCK_PAGE = "struck";
const ALL_PAGE = "all";
const GROUP_PAGE = "g:";
const ONE_PAGE = "a:";

const metalName = (tier: number): string => COIN_METALS[tier]?.name ?? "";

/**
 * The numbers of the profile view (`getProfileView`), from the same functions,
 * without its ranks, items and tags: those cost more than all of these.
 */
async function numbersOf({
	steamId,
	userId,
}: MenuPlayer): Promise<AchievementNumbers> {
	const [profile, activity, casino, playtime, runs] = await Promise.all([
		loadProfileDoc(steamId),
		activityCounts(userId),
		casinoStats(userId),
		playtimeOf(steamId),
		contractRunsOf(userId),
	]);
	return {
		activity,
		casino,
		stats: buildStats(profile, playtime?.total ?? null, runs),
	};
}

/** Counted again on the first page only, so walking through the pages is cheap. */
function statesOf(
	player: MenuPlayer,
	fresh: boolean
): Promise<AchievementState[]> {
	const key = `game:achievements:${player.steamId}`;
	if (fresh) {
		clearCache(key);
	}
	return cached(key, PROFILE_AGGREGATES_TTL_MS, async () =>
		achievementStates(await numbersOf(player))
	);
}

const isStruck = (state: AchievementState): boolean => state.tier >= 0;

const share = ({ next, value }: AchievementState): number =>
	next === null ? 0 : value / next;

/** "Body Count: 1,240/10K", or its metal when there is no next coin. */
function progressRow({
	achievement,
	next,
	tier,
	value,
}: AchievementState): MenuRow {
	const state =
		next === null
			? metalName(tier)
			: `${compactNumber(value)}/${compactNumber(next)}`;
	return {
		id: ONE_PAGE + achievement.id,
		kind: "page",
		text: `${achievement.name}: ${state}`,
	};
}

function firstScreen(states: AchievementState[]): MenuScreen {
	const closest = states
		.filter((state) => state.next !== null)
		.sort((a, b) => share(b) - share(a))
		.slice(0, CLOSEST);
	const struck = states.filter(isStruck).length;
	return {
		rows: [
			...closest.map((state, i) => ({
				...progressRow(state),
				gap: i === closest.length - 1,
			})),
			{
				id: STRUCK_PAGE,
				kind: "page",
				off: struck === 0,
				text: `Struck: ${struck} of ${states.length} achievements`,
			},
			{ id: ALL_PAGE, kind: "page", text: "All achievements" },
		],
		text: [
			`${coinCount(states)} of ${COIN_TOTAL} coins struck.`,
			closest.length > 0
				? "Closest to the next coin:"
				: "Nothing left to do here.",
		],
		title: TITLE,
	};
}

function struckScreen(states: AchievementState[]): MenuScreen {
	const best = bestCoins(states, states.length);
	return {
		rows: best.map(({ achievement, tier }) => ({
			id: ONE_PAGE + achievement.id,
			kind: "page",
			text: `${achievement.name}: ${metalName(tier)}`,
		})),
		text: [
			best.length > 0
				? "Your best coin of each achievement."
				: "No coins struck yet. The first goals are close.",
		],
		title: `${TITLE} -> Struck`,
	};
}

function allScreen(states: AchievementState[]): MenuScreen {
	return {
		rows: ACHIEVEMENT_GROUPS.map(({ id, name }) => {
			const group = states.filter((s) => s.achievement.group === id);
			const total = group.length * COIN_METALS.length;
			return {
				id: GROUP_PAGE + id,
				kind: "page",
				text: `${name}: ${coinCount(group)} of ${total} coins`,
			};
		}),
		text: [
			`Every achievement has ${COIN_METALS.length} coins: ${COIN_METALS.map((metal) => metal.name).join(", ")}.`,
		],
		title: `${TITLE} -> All`,
	};
}

function groupScreen(states: AchievementState[], id: string): MenuScreen {
	const group = ACHIEVEMENT_GROUPS.find((one) => one.id === id);
	if (!group) {
		throw notFound();
	}
	return {
		rows: states
			.filter((state) => state.achievement.group === group.id)
			.map(progressRow),
		text: [group.blurb],
		title: `${TITLE} -> ${group.name}`,
	};
}

/** One achievement: what to do for the next coin, and its four goals. */
function oneScreen(states: AchievementState[], id: string): MenuScreen {
	const state = states.find((one) => one.achievement.id === id);
	if (!state) {
		throw notFound();
	}
	const { achievement, next, tier, value } = state;
	return {
		rows: achievement.goals.map((goal, i) => ({
			id: `goal:${i}`,
			kind: "info",
			text: `${metalName(i)}: ${compactNumber(goal)}${i <= tier ? " (struck)" : ""}`,
		})),
		text:
			next === null
				? ["Every coin is struck.", `So far: ${fullNumber(value)}`]
				: [
						`${taskText(achievement, next)} for ${metalName(tier + 1)}.`,
						`So far: ${fullNumber(value)} of ${fullNumber(next)}`,
					],
		title: `${TITLE} -> ${achievement.name}`,
	};
}

function screenOf(states: AchievementState[], page: string): MenuScreen {
	if (page === "") {
		return firstScreen(states);
	}
	if (page === STRUCK_PAGE) {
		return struckScreen(states);
	}
	if (page === ALL_PAGE) {
		return allScreen(states);
	}
	if (page.startsWith(GROUP_PAGE)) {
		return groupScreen(states, page.slice(GROUP_PAGE.length));
	}
	if (page.startsWith(ONE_PAGE)) {
		return oneScreen(states, page.slice(ONE_PAGE.length));
	}
	throw notFound();
}

export const achievementsMenu: PlayerMenu = {
	screen: async (player, page) => ({
		...screenOf(await statesOf(player, page === ""), page),
		site: `/u/${player.steamId}/achievements`,
	}),
};
