// The pictures of the Machine Attacks packs (#1557): each episode's pack shows
// a real in-game picture of its own map, and its Hard pack a different one of
// the same map. The Hellburg pack (#1856) shows its map's cover. Read from the
// map database, so a new picture of a map shows here too. The menu pictures of
// the map library are no source: a pack whose map has no picture left keeps its
// group's.

import { MapEntryModel, MapShotModel } from "@hype/db";
import {
	MVM_CHALLENGE_PACKS,
	type MvmChallengeMission,
} from "@hype/game-contract";
import type { Types } from "mongoose";

import { mapKey } from "../maps/keys";
import { cached } from "../stats/cache";

/** Every map of these packs starts with one of them. */
const PACK_MAPS = /^mvm_(?:ma_|hellburg)/i;
const ART_TTL_MS = 60_000;

export interface PackShot {
	id: string;
	mapName: string;
	url: string;
}

/** The first two different pictures of a map, its chosen cover first. */
function twoPictures(
	shots: readonly PackShot[],
	covers: ReadonlySet<string>
): string[] {
	const first = shots.find((s) => covers.has(s.id)) ?? shots[0];
	if (!first) {
		return [];
	}
	const others = shots.filter((s) => s.url !== first.url);
	// Two versions of a map can have the same view, so the same version first.
	const second =
		others.find((s) => mapKey(s.mapName) === mapKey(first.mapName)) ??
		others[0];
	return second ? [first.url, second.url] : [first.url];
}

/** The pictures of a mission's own maps. */
const ownShots = (
	shots: readonly PackShot[],
	mission: MvmChallengeMission
): PackShot[] =>
	shots.filter((s) =>
		mission.maps.some((map) => mapKey(s.mapName).startsWith(map))
	);

/**
 * Picture URL by `ChallengeSet.seasonKey`. `shots` are the approved pictures,
 * newest first; `covers` the ids of the chosen map covers.
 */
export function pickPackArt(
	shots: readonly PackShot[],
	covers: ReadonlySet<string>
): Map<string, string> {
	const out = new Map<string, string>();
	for (const [id, mission] of Object.entries(MVM_CHALLENGE_PACKS.ma.missions)) {
		const [normal, hard] = twoPictures(ownShots(shots, mission), covers);
		if (normal) {
			out.set(`ma-${id}`, normal);
		}
		if (hard) {
			out.set(`ma-${id}-hard`, hard);
		}
	}
	for (const [id, mission] of Object.entries(
		MVM_CHALLENGE_PACKS.hellburg.missions
	)) {
		const [cover] = twoPictures(ownShots(shots, mission), covers);
		if (cover) {
			out.set(`hellburg-${id}`, cover);
		}
	}
	return out;
}

async function loadPackArt(): Promise<Map<string, string>> {
	const [entries, shots] = await Promise.all([
		MapEntryModel.find(
			{ coverId: { $ne: null }, name: PACK_MAPS },
			{ coverId: 1 }
		).lean<{ coverId: Types.ObjectId }[]>(),
		MapShotModel.find(
			// An overview is a drawing from above, not a view of the game.
			{
				kind: { $ne: "overview" },
				mapName: PACK_MAPS,
				status: "approved",
				url: { $gt: "" },
			},
			{ mapName: 1, url: 1 }
		)
			.sort({ takenAt: -1 })
			.lean<{ _id: Types.ObjectId; mapName: string; url: string }[]>(),
	]);
	return pickPackArt(
		shots.map((s) => ({ id: String(s._id), mapName: s.mapName, url: s.url })),
		new Set(entries.map((e) => String(e.coverId)))
	);
}

// Under the map list's prefix, so clearing that list clears these too.
export const packArt = () =>
	cached("maps:list:pack-art", ART_TTL_MS, loadPackArt);
