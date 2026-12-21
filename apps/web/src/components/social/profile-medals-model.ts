import {
	type PlayerMedals,
	yearsBetween,
} from "@hype/contracts/medal-progress";
import type { PlayerLevelsResponse } from "@hype/contracts/player-levels";
import type {
	PlayerSeasonsResponse,
	SeasonDto,
} from "@hype/contracts/progression";

import type { BadgeFamily } from "@/components/badges/badge-window-model";
import {
	type Medal,
	type MedalFamily,
	type MedalSources,
	medalCollection,
} from "@/components/inventory/medals/medal-catalog";

/*
 * The profile's Medals card (#769), pure: the same medal collection as
 * /inventory/medals, built from the reads any visitor may make, cut to the
 * medals earned, family by family. profile-medals-card.tsx draws it.
 */

/** The medals a shelf shows before "Show all". */
export const SHELF_SHOWN = 8;

/** One family's earned medals, the newest (highest) first. */
export interface MedalShelf {
	family: MedalFamily;
	medals: Medal[];
	title: string;
}

/** The collection's sources from a profile's public reads. */
export function profileMedalSources({
	levels,
	medals,
	now,
	seasonList,
	seasons,
}: {
	levels: PlayerLevelsResponse | null;
	medals: PlayerMedals | null;
	now: Date;
	seasonList: readonly SeasonDto[];
	seasons: PlayerSeasonsResponse | null;
}): MedalSources {
	const since = medals?.progress.memberSince
		? new Date(medals.progress.memberSince)
		: null;
	return {
		flair: medals?.flair ?? null,
		levels,
		progress: medals?.progress ?? null,
		seasonList,
		seasons,
		tierOnly: true,
		years: since ? yearsBetween(since, now) : null,
	};
}

/** Every family with a medal earned, in the collection's order. */
export function earnedShelves(sources: MedalSources): MedalShelf[] {
	return medalCollection(sources)
		.map((g) => ({
			family: g.family,
			medals: g.medals.filter((m) => m.earned).reverse(),
			title: g.title,
		}))
		.filter((s) => s.medals.length > 0);
}

/**
 * The badge window family (#773) that lists a medal's family, or null when
 * the medal opens on its own (the medal viewer).
 */
export function windowFamily(family: MedalFamily): BadgeFamily | null {
	switch (family) {
		case "career":
		case "prestige":
			return "career";
		case "season":
			return "season";
		case "rebirth":
			return "rebirth";
		default:
			return null;
	}
}
