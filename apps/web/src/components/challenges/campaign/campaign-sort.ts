// The order of the campaign contracts (#1686), and the facts about a campaign
// that the order and the filters share: what it pays, how far it is. Pure.
import { plainText } from "@hype/contracts/colour-codes";
import { itemFilterType } from "@hype/contracts/item-type-names";
import { ITEM_QUALITIES, normalizeQuality } from "@hype/contracts/items";
import { compareStepNames } from "@hype/contracts/step-order";

import { visibleSteps } from "../hub-search";
import type { HubSet, RewardView } from "../types";
import { type CampaignGroup, isStepDone, isWaiting } from "./campaign-model";

/** The same names as on the other contracts pages, so old links still sort. */
export const CAMPAIGN_SORTS = [
	"board",
	"progress",
	"ending",
	"reward",
	"newest",
	"az",
] as const;
export type CampaignSort = (typeof CAMPAIGN_SORTS)[number];

/** new: nothing done yet. active: some progress. done: every step finished. */
export const CAMPAIGN_STATUSES = ["new", "active", "done"] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

/** Everything the campaign pays: its bonus and the steps a player can read. */
export const rewardsOf = (set: HubSet): RewardView[] => [
	...set.rewards,
	...visibleSteps(set).flatMap((step) => step.rewards),
];

/** The item type, or what an amount is of: "Credits", "XP". */
export const rewardType = (reward: RewardView): string =>
	reward.type === "Display"
		? plainText(reward.name).trim()
		: itemFilterType(reward.type);

export function statusOf(set: HubSet): CampaignStatus {
	const steps = set.challenges;
	if (
		set.buckets.includes("completed") ||
		(steps.length > 0 && steps.every(isStepDone))
	) {
		return "done";
	}
	return steps.some((step) => step.progress > 0 || isStepDone(step))
		? "active"
		: "new";
}

/** How far the whole campaign is, 0 to 1: the average of its steps. */
export function shareDone(set: HubSet): number {
	if (set.challenges.length === 0) {
		return 0;
	}
	const sum = set.challenges.reduce((total, step) => {
		if (isStepDone(step)) {
			return total + 1;
		}
		const goal = step.points ?? 0;
		return goal > 0 ? total + Math.max(0, step.progress) / goal : total;
	}, 0);
	return sum / set.challenges.length;
}

const AMOUNTS: ReadonlySet<string> = new Set(["credits", "gems", "xp"]);

/**
 * Bigger first, compared part by part in the order of the other contracts
 * pages: Titan Plus, money, items (the rarest one, then how many), XP.
 */
function rewardKey(set: HubSet): number[] {
	const rewards = rewardsOf(set);
	const amountOf = (reward: RewardView) =>
		reward.type === "Display" ? rewardType(reward).toLowerCase() : "";
	const sum = (amount: string) =>
		rewards
			.filter((reward) => amountOf(reward) === amount)
			.reduce((total, reward) => total + reward.quantity, 0);
	const items = rewards.filter((reward) => !AMOUNTS.has(amountOf(reward)));
	const rank = (reward: RewardView) => {
		const quality = normalizeQuality(reward.quality);
		return quality ? ITEM_QUALITIES.indexOf(quality) + 1 : 0;
	};
	return [
		set.plusMonths,
		sum("credits"),
		sum("gems"),
		Math.max(0, ...items.map(rank)),
		items.reduce((total, reward) => total + reward.quantity, 0),
		sum("xp"),
	];
}

/** Sooner first, then no end date, then the ones that ended, latest first. */
function endingKey(set: HubSet, nowMs: number): number[] {
	const end = set.expiresAt ? new Date(set.expiresAt).getTime() : Number.NaN;
	if (Number.isNaN(end)) {
		return [1, 0];
	}
	return end > nowMs ? [0, end] : [2, -end];
}

/** Closest to done first, then what cannot be played yet, then the finished. */
function progressKey(set: HubSet): number[] {
	if (statusOf(set) === "done") {
		return [2, 0];
	}
	return [isWaiting(set) ? 1 : 0, -shareDone(set)];
}

/** When it opened; one without a date goes last. */
const newestKey = (set: HubSet): number[] => {
	const opened = set.unlockAt ? new Date(set.unlockAt).getTime() : Number.NaN;
	return Number.isNaN(opened) ? [1, 0] : [0, -opened];
};

/** Sort key of a campaign: smaller comes first. Ties keep the page's order. */
function sortKey(set: HubSet, sort: CampaignSort, nowMs: number): number[] {
	switch (sort) {
		case "ending":
			return endingKey(set, nowMs);
		case "newest":
			return newestKey(set);
		case "progress":
			return progressKey(set);
		case "reward":
			return rewardKey(set).map((part) => -part);
		default:
			return [];
	}
}

function compareKeys(a: readonly number[], b: readonly number[]): number {
	const at = a.findIndex((part, index) => part !== b[index]);
	return at === -1 ? 0 : (a[at] ?? 0) - (b[at] ?? 0);
}

/**
 * The groups in one order across all of them: a group per campaign, so the
 * list can show them one after the other.
 */
export function sortGroups(
	groups: readonly CampaignGroup[],
	sort: CampaignSort,
	nowMs: number
): CampaignGroup[] {
	const rows = groups.flatMap(({ category, sets }) =>
		sets.map((set) => ({ category, key: sortKey(set, sort, nowMs), set }))
	);
	rows.sort((a, b) =>
		sort === "az"
			? compareStepNames(plainText(a.set.name), plainText(b.set.name))
			: compareKeys(a.key, b.key)
	);
	return rows.map(({ category, set }) => ({ category, sets: [set] }));
}

/** The sorts that have something to sort by, and the chosen one. */
export function sortsFor(
	sets: readonly HubSet[],
	chosen: CampaignSort
): CampaignSort[] {
	const has: Partial<Record<CampaignSort, (set: HubSet) => boolean>> = {
		ending: (set) => set.expiresAt !== null,
		newest: (set) => !!set.unlockAt,
		reward: (set) => set.plusMonths > 0 || rewardsOf(set).length > 0,
	};
	return CAMPAIGN_SORTS.filter((sort) => {
		const test = has[sort];
		return sort === chosen || !test || sets.some(test);
	});
}
