// "Challenge now" (#1894): what the buttons on the site can ask for, so none
// shows where no server of ours can run it.
import type { ChallengeTargets } from "@hype/contracts/challenge-now";

import { isFlagEnabled } from "../../core/flags";
import { cached } from "../../stats/cache";
import { loadWorld } from "./world";

const TARGETS_TTL_MS = 30_000;

async function readTargets(): Promise<ChallengeTargets> {
	const on = await isFlagEnabled("challengeNow");
	if (!on) {
		return { missions: {}, on, places: [], servers: [] };
	}
	const world = await loadWorld(new Date());
	const missions = new Map<string, Set<string>>();
	const places = new Map<string, { maps: Set<string>; modes: string[] }>();
	for (const server of world.values()) {
		for (const map of server.maps) {
			const modes = [...server.modesOn(map)];
			const place = places.get(modes.join("|")) ?? { maps: new Set(), modes };
			place.maps.add(map);
			places.set(modes.join("|"), place);
			const its = server.missions.get(map.toLowerCase());
			if (its) {
				const all = missions.get(map.toLowerCase()) ?? new Set();
				for (const mission of its) {
					all.add(mission);
				}
				missions.set(map.toLowerCase(), all);
			}
		}
	}
	return {
		missions: Object.fromEntries(
			[...missions].map(([map, names]) => [map, [...names]])
		),
		on,
		places: [...places.values()].map(({ maps, modes }) => ({
			maps: [...maps],
			modes,
		})),
		servers: [...world.values()].map(({ id, pingUrl, region }) => ({
			id,
			pingUrl,
			region,
		})),
	};
}

/** What the buttons can ask for right now. */
export const challengeTargets = (): Promise<ChallengeTargets> =>
	cached("servers:challenge:targets", TARGETS_TTL_MS, readTargets);
