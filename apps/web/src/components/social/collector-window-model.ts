/**
 * The collector window's model (#1212), pure and unit tested: a collector
 * track's tiers, straight from the medal collection's collector group (#769,
 * medal-catalog.ts: ranks from collectorFrom and COLLECTOR_RANKS, then the
 * Completionist), and where a player stands on it from the levels read.
 */
import {
	COLLECTOR_RANKS,
	type CollectorKind,
	collectorPointsFor,
} from "@hype/contracts/collector-levels";
import type { PlayerLevelsResponse } from "@hype/contracts/player-levels";

import {
	collectorFrom,
	type Medal,
	type MedalSources,
	medalCollection,
} from "@/components/inventory/medals/medal-catalog";

export const COLLECTOR_KINDS: readonly CollectorKind[] = ["items", "cards"];

const TOP_RANK = COLLECTOR_RANKS.length - 1;

/** One tier of a track: a rank, or the Completionist (rank null). */
export interface CollectorTier {
	/** First collector level of the rank; null for the Completionist. */
	from: number | null;
	medal: Medal;
	/** "Hoarder", "Completionist". */
	name: string;
	rank: number | null;
	/** Last level of the rank; null for the top rank and the Completionist. */
	to: number | null;
}

export interface CollectorTrack {
	completionist: CollectorTier | null;
	note: string;
	/** The six ranks, Rookie to Archivist. */
	ranks: CollectorTier[];
	title: string;
}

/** The medal collection's sources with only the levels read known. */
const sourcesOf = (levels: PlayerLevelsResponse | null): MedalSources => ({
	flair: null,
	levels,
	progress: null,
	seasonList: [],
	seasons: null,
	years: null,
});

/** The rank (0 Rookie to 5 Archivist) of a collector level. */
export const collectorRankOf = (level: number): number =>
	Math.min(TOP_RANK, Math.max(0, Math.floor(level / 5)));

/** The track's tiers, earned or not, from the medal collection's group. */
export function collectorTrack(
	kind: CollectorKind,
	levels: PlayerLevelsResponse | null
): CollectorTrack {
	const prefix = `collector-${kind}-`;
	const group = medalCollection(sourcesOf(levels)).find(
		(g) =>
			g.family === "collector" && g.medals.some((m) => m.id.startsWith(prefix))
	);
	const ranks: CollectorTier[] = [];
	let completionist: CollectorTier | null = null;
	for (const medal of group?.medals ?? []) {
		const rest = medal.id.slice(prefix.length);
		if (rest === "complete") {
			completionist = {
				from: null,
				medal,
				name: "Completionist",
				rank: null,
				to: null,
			};
			continue;
		}
		const rank = Number(rest);
		if (!Number.isInteger(rank)) {
			continue;
		}
		ranks.push({
			from: collectorFrom(rank),
			medal,
			name: COLLECTOR_RANKS[rank] ?? medal.name,
			rank,
			to: rank < TOP_RANK ? collectorFrom(rank + 1) - 1 : null,
		});
	}
	return {
		completionist,
		note: group?.note ?? "",
		ranks,
		title: group?.title ?? "",
	};
}

/** A player's place on a track, from their collector level and points. */
export interface CollectorPlace {
	complete: boolean;
	level: number;
	/** Levels to the next rank; 0 at the top rank. */
	levelsToRank: number;
	/** The next rank's index, null at the top rank. */
	nextRank: number | null;
	/** Collector points, when the read gave them. */
	points: number | null;
	/**
	 * Points toward the target and the target's span: the next rank's first
	 * level, or at the top rank the next level. Null without points.
	 */
	progress: { into: number; need: number; target: number } | null;
	rank: number;
	sets: number | null;
	setsDone: number | null;
	unique: number | null;
}

export function collectorPlace(
	standing: NonNullable<PlayerLevelsResponse["items"]>
): CollectorPlace {
	const level = Math.max(1, Math.floor(standing.level));
	const rank = collectorRankOf(level);
	const nextRank = rank < TOP_RANK ? rank + 1 : null;
	const points = standing.points ?? null;
	// Toward the next rank's first level; past the top rank, the next level.
	const start = nextRank === null ? level : collectorFrom(rank);
	const target = nextRank === null ? level + 1 : collectorFrom(nextRank);
	const base = collectorPointsFor(start);
	const progress =
		points === null
			? null
			: {
					into: Math.max(0, points - base),
					need: collectorPointsFor(target) - base,
					target,
				};
	return {
		complete: standing.complete,
		level,
		levelsToRank: nextRank === null ? 0 : collectorFrom(nextRank) - level,
		nextRank,
		points,
		progress,
		rank,
		sets: standing.sets ?? null,
		setsDone: standing.setsDone ?? null,
		unique: standing.unique ?? null,
	};
}
