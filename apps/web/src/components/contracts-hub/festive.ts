// Festive contracts on the hub (#482): a contract tagged with a season's id
// (`HubContract.season`, for example "christmas-2026") counts toward that
// season's Flair reward (Santa Hat 2026) while the season runs. The marker
// and the progress line read the season from the Flair catalogue, so nothing
// festive shows before or after its dates. Pure: no React, no API calls.
import { plainText } from "@hype/contracts/colour-codes";
import type { FlairMine } from "@hype/contracts/flair";
import {
	type FlairItem,
	SEASON_FLAIR,
	seasonOpen,
} from "@hype/contracts/flair-catalog";
import type { Route } from "next";

import type { HubContract } from "./types";

/** Where the season reward is shown: the hat tiles of the Loadout's look. */
export const SEASON_REWARD_HREF = "/loadout/site#look" as Route;

/**
 * The season reward a contract counts toward at `nowMs`: the season item of
 * its season while that season runs. Null for an untagged contract, a season
 * without a reward, and outside the season's dates.
 */
export function festiveReward(
	contract: Pick<HubContract, "season">,
	nowMs: number
): FlairItem | null {
	if (!contract.season) {
		return null;
	}
	return (
		SEASON_FLAIR.find(
			(item) => item.season?.id === contract.season && seasonOpen(item, nowMs)
		) ?? null
	);
}

/** The reward of the first festive contract on the hub, or null when none is. */
export function hubFestiveReward(
	contracts: readonly Pick<HubContract, "season">[],
	nowMs: number
): FlairItem | null {
	for (const contract of contracts) {
		const reward = festiveReward(contract, nowMs);
		if (reward) {
			return reward;
		}
	}
	return null;
}

export interface FestiveCount {
	done: number;
	earned: boolean;
	need: number;
	/** "2 of 5 festive contracts toward Santa Hat 2026". */
	text: string;
}

/**
 * The player's progress toward `reward` from GET /api/flair/mine (the same
 * entry the Loadout's hat tile shows). Null without an entry: the season is
 * closed or no contract of it is enabled, so there is nothing to count.
 */
export function festiveProgress(
	reward: FlairItem,
	mine: Pick<FlairMine, "owned" | "seasonProgress"> | undefined
): FestiveCount | null {
	const entry = mine?.seasonProgress?.find((p) => p.itemId === reward.id);
	const owned = mine?.owned.includes(reward.id) ?? false;
	if (!(entry && (entry.open || owned))) {
		return null;
	}
	const contractsName = reward.season?.contractsName ?? "contracts";
	const need = Math.max(1, entry.need);
	const earned = owned || entry.done >= need;
	const done = earned ? need : Math.max(0, Math.min(entry.done, need));
	const count = `${done} of ${need} ${contractsName}`;
	const name = plainText(reward.name);
	return {
		done,
		earned,
		need,
		text: earned ? `${name} earned: ${count} done` : `${count} toward ${name}`,
	};
}
