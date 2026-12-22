// The career level, the Contributor mark and the guild tag next to a player's
// picture or name, for the places whose own data has none of them: one read
// for all the players a page shows.
//
// The level is the shown one (core/shown-level.ts), public for every player:
// a private profile still shows its career level on its page, its card, its
// posts and the boards, and so are the two marks (core/player-marks.ts).
// Nothing else of the profile is in the answer. An id without a profile is
// left out, so the page draws nothing for it.
import type { LevelTags } from "@hype/contracts/social";
import { type mongoose, ProfileModel } from "@hype/db";

import { loadPlayerMarks } from "../core/player-marks";
import {
	levelTag,
	SHOWN_LEVEL_FIELDS,
	type ShownLevelSource,
} from "../core/shown-level";
import { cached } from "../stats/cache";

const CACHE_MS = 2 * 60_000;

/** The level tags of `steamIds`, by SteamID64, uncached. */
export async function readLevelTags(
	steamIds: readonly string[]
): Promise<LevelTags> {
	if (steamIds.length === 0) {
		return { levels: {} };
	}
	const profiles = await ProfileModel.find(
		{ steamId: { $in: [...steamIds] } },
		{ _id: 0, steamId: 1, userId: 1, ...SHOWN_LEVEL_FIELDS }
	).lean<
		(ShownLevelSource & {
			steamId: string;
			userId: mongoose.Types.ObjectId;
		})[]
	>();
	const marks = await loadPlayerMarks(profiles.map((p) => String(p.userId)));
	return {
		levels: Object.fromEntries(
			profiles.map((profile) => {
				const { contributor, guild } = marks.get(String(profile.userId)) ?? {};
				return [
					profile.steamId,
					{
						...levelTag(profile),
						...(contributor ? { contributor } : {}),
						...(guild ? { guild } : {}),
					},
				];
			})
		),
	};
}

/**
 * GET /api/social/levels: the same answer for everybody, at most 2 minutes
 * old. The order of the ids and repeats do not matter.
 */
export function levelTags(steamIds: readonly string[]): Promise<LevelTags> {
	const ids = [...new Set(steamIds)].sort();
	return cached(`social:level-tags:${ids.join(",")}`, CACHE_MS, () =>
		readLevelTags(ids)
	);
}
