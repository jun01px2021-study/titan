// The words of the campaign filters (#1686). The sort menu and the names of
// classes, maps and modes are the ones the other contracts pages use.
import type { TfClassName } from "@hype/contracts/contracts-hub";
import { itemTypeName } from "@hype/contracts/item-type-names";
import { mapLabel, modeLabel } from "@hype/contracts/law-notes";
import { className } from "@hype/contracts/law-words";

import type { CampaignFacet } from "./campaign-filters";
import type { CampaignStatus } from "./campaign-sort";

/** The Titan Plus months a campaign pays, among the reward types. */
export const PLUS_REWARD = "plus";

export const FACET_LABELS: Readonly<Record<CampaignFacet, string>> = {
	cls: "Class",
	group: "Campaign group",
	map: "Map",
	mode: "Game mode",
	reward: "Reward",
	status: "Progress",
};

/** The first option of each filter: the filter is off. */
export const FACET_ALL: Readonly<Record<CampaignFacet, string>> = {
	cls: "All classes",
	group: "All groups",
	map: "All maps",
	mode: "All game modes",
	reward: "All rewards",
	status: "Any progress",
};

const STATUS_LABELS: Readonly<Record<CampaignStatus, string>> = {
	active: "Started",
	done: "Finished",
	new: "Not started",
};

/** What one value of a filter reads as. `groups`: group names by id. */
export function facetName(
	facet: CampaignFacet,
	value: string,
	groups: ReadonlyMap<string, string>
): string {
	switch (facet) {
		case "cls":
			return className(value as TfClassName);
		case "group":
			return groups.get(value) ?? "Unknown group";
		case "map":
			return mapLabel(value);
		case "mode":
			return modeLabel(value);
		case "reward":
			return value === PLUS_REWARD ? "Titan Plus" : itemTypeName(value);
		case "status":
			return STATUS_LABELS[value as CampaignStatus] ?? value;
		default:
			return value;
	}
}
