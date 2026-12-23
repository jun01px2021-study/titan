// Challenge hub search: which challenge sets a query keeps. Pure, so the hub,
// its tabs and the category dialog all show the same sets.
import { itemTypeName } from "@hype/contracts/item-type-names";
import { mapLabel, modeLabel } from "@hype/contracts/law-notes";
import { filterByWords } from "@hype/contracts/search-words";

import type {
	Hub,
	HubCategory,
	HubChallenge,
	HubSet,
	RewardView,
	SetBucket,
} from "./types";

/**
 * The steps a player can read: the open ones, and those with an opening date
 * (a preview). A step with no date has no name here, so neither a search nor
 * a filter gives it away.
 */
export const visibleSteps = (set: HubSet): HubChallenge[] =>
	set.challenges.filter((c) => c.name !== null);

/** XP, Credits and Gems are items of the type "Display": their name says it. */
const rewardText = (reward: RewardView): string[] => [
	reward.label,
	reward.name,
	reward.type === "Display" ? "" : itemTypeName(reward.type),
];

/** A step's name and task, the maps and modes it counts in, and its rewards. */
const stepText = (step: HubChallenge): string[] => [
	step.name ?? "",
	step.description ?? "",
	...(step.rules?.maps ?? []).flatMap((m) => [m.pattern, mapLabel(m.pattern)]),
	...(step.rules?.modes ?? []).map(modeLabel),
	...step.rewards.flatMap(rewardText),
];

/**
 * What a set search reads: its category, its own name and description, the
 * host, its rewards and the steps a player can read.
 */
export function setSearchText(category: HubCategory, set: HubSet): string {
	return [
		category.name,
		category.description,
		set.name,
		set.description,
		set.host?.name ?? "",
		set.plusMonths > 0 ? "Titan Plus" : "",
		...set.rewards.flatMap(rewardText),
		...visibleSteps(set).flatMap(stepText),
	].join(" ");
}

/** The hub with only the sets that match `query` (all of them for none). */
export function searchHub(hub: Hub, query: string): Hub {
	return {
		...hub,
		categories: hub.categories.map((category) => ({
			...category,
			sets: filterByWords(category.sets, query, (set) =>
				setSearchText(category, set)
			),
		})),
	};
}

/**
 * What a list of sets shows: one bucket, `live` (every set that runs now or
 * has a start date: live sets start on their own, so not started, running and
 * paused are one list), or every set for the leaderboard.
 */
export type SetList = SetBucket | "live" | "leaderboard";

const LIVE: readonly SetBucket[] = ["available", "active", "disabled"];

/**
 * The campaign of an event that runs now, which the viewer gets by joining
 * the event's server (#1495). Until then it is in none of their buckets.
 */
export const waitsForEvent = (set: HubSet): boolean =>
	!!set.event && set.buckets.length === 0 && !set.expired;

/**
 * When a campaign that is not open yet starts (#1684): every contract of it
 * waits for a date. null: it is open, over, or nobody knows its start.
 */
export function startsAt(set: HubSet): string | null {
	if (set.event || set.hasCode || set.expired || set.buckets.length > 0) {
		return null;
	}
	const dates = set.challenges.map((c) => (c.locked ? c.unlockAt : null));
	const [first = null] = [...dates].sort((a, b) =>
		(a ?? "").localeCompare(b ?? "")
	);
	return dates.includes(null) ? null : first;
}

/** Whether a list shows the set. */
export function isIn(set: HubSet, list: SetList): boolean {
	if (list === "leaderboard") {
		return true;
	}
	if (list === "live") {
		return (
			waitsForEvent(set) ||
			startsAt(set) !== null ||
			(!set.expired && set.buckets.some((b) => LIVE.includes(b)))
		);
	}
	return set.buckets.includes(list);
}

/** Sets of one tab: the bucket's sets, the live ones, or every set. */
export const setsIn = (category: HubCategory, list: SetList): HubSet[] =>
	category.sets.filter((set) => isIn(set, list));

/** How many sets a tab shows. */
export const setCount = (hub: Hub, list: SetList): number =>
	hub.categories.reduce((n, c) => n + setsIn(c, list).length, 0);
