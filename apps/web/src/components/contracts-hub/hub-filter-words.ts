// The words of the hub filters: every chip, the sort menu and the groups of
// the filter panel. The values come from `@hype/contracts/contracts-hub-view`.
import type { TfClassName } from "@hype/contracts/contracts-hub";
import {
	ANY,
	type HubFacet,
	type HubSort,
	type HubStatus,
} from "@hype/contracts/contracts-hub-view";
import { mapLabel, modeLabel } from "@hype/contracts/law-notes";
import { className } from "@hype/contracts/law-words";

import { KIND, TIERS } from "./kind-meta";
import type { ClassTier, ContractKind } from "./types";

export const STATUS_WORDS: Record<HubStatus, string> = {
	active: "In progress",
	claimed: "Claimed",
	ended: "Ended",
	new: "Not started",
	ready: "Ready to claim",
};

export const SORT_WORDS: Record<HubSort, string> = {
	az: "A to Z",
	board: "Recommended",
	difficulty: "Hardest first",
	ending: "Ending soonest",
	newest: "Newest",
	progress: "Closest to done",
	reward: "Biggest reward",
};

const TRACK_WORDS: Record<string, string> = {
	tracked: "Tracked",
	untracked: "Not tracked",
};

const REWARD_WORDS: Record<string, string> = {
	battlepassXp: "Pass XP",
	credits: "Credits",
	gems: "Gems",
	item: "Items",
	luckycoins: "Lucky coins",
	plus: "Titan Plus",
	xp: "XP",
};

const TIME_WORDS: Record<string, string> = {
	event: "Event",
	none: "No time limit",
	timed: "Timed",
};

const ANY_WORDS: Partial<Record<HubFacet, string>> = {
	cls: "Any class",
	map: "Any map",
	mode: "Any mode",
};

/** The heading of each group in the filter panel. */
export const FACET_WORDS: Record<HubFacet, string> = {
	cls: "Class",
	from: "From",
	kind: "Type",
	level: "Difficulty",
	map: "Map",
	mode: "Game mode",
	reward: "Reward",
	status: "Status",
	tier: "Tier",
	time: "Time limit",
	track: "Tracked",
};

const tierName = (tier: string): string =>
	tier === "hard" ? "Hard daily" : (TIERS[tier as ClassTier]?.name ?? tier);

/** What one filter value reads as on its chip. */
export function facetLabel(facet: HubFacet, value: string): string {
	if (value === ANY) {
		return ANY_WORDS[facet] ?? value;
	}
	switch (facet) {
		case "cls":
			return className(value as TfClassName);
		case "from":
			return KIND.challenge.label;
		case "kind":
			return KIND[value as ContractKind]?.plural ?? value;
		case "level":
			return `${value} ${value === "1" ? "star" : "stars"}`;
		case "map":
			return mapLabel(value);
		case "mode":
			return modeLabel(value);
		case "reward":
			return REWARD_WORDS[value] ?? value;
		case "status":
			return STATUS_WORDS[value as HubStatus] ?? value;
		case "tier":
			return tierName(value);
		case "time":
			return TIME_WORDS[value] ?? value;
		case "track":
			return TRACK_WORDS[value] ?? value;
		default:
			return value;
	}
}
