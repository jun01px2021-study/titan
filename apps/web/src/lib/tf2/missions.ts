// Saved MvM missions on titan.tf's API (`/api/tf2/creations/missions`, the
// same routes as loadouts in apps/server/src/routes/tf2-creations/routes.ts).
// The Mission Maker reads and writes its account copies through these calls
// and nothing else; the server checks every body against the contract again.

import {
	type BrowseSort,
	type MissionCreation,
	TF2_CREATIONS_API_PATH,
} from "@hype/contracts/tf2-creations/index";
import { missionContract } from "@hype/contracts/tf2-creations/mission";

import { api } from "@/lib/api-client";

export const MISSIONS_API_PATH = `${TF2_CREATIONS_API_PATH}/${missionContract.path}`;

const one = (slug: string) =>
	`${MISSIONS_API_PATH}/${encodeURIComponent(slug)}`;

/** Public missions, newest or most saved first. */
export function browseMissions(query: {
	cursor?: string;
	sort?: BrowseSort;
}): Promise<MissionCreation["Page"]> {
	return api.get<MissionCreation["Page"]>(MISSIONS_API_PATH, {
		cursor: query.cursor,
		sort: query.sort,
	});
}

/** The signed-in player's own missions, last edited first. */
export function myMissions(cursor?: string): Promise<MissionCreation["Page"]> {
	return api.get<MissionCreation["Page"]>(`${MISSIONS_API_PATH}/mine`, {
		cursor,
	});
}

/** One mission by its share slug; a private one answers 404 to others. */
export function getMission(slug: string): Promise<MissionCreation["Detail"]> {
	return api.get<MissionCreation["Detail"]>(one(slug));
}

export function createMission(
	input: MissionCreation["CreateInput"]
): Promise<MissionCreation["Detail"]> {
	return api.post<MissionCreation["Detail"]>(MISSIONS_API_PATH, input);
}

export function updateMission(
	slug: string,
	input: MissionCreation["UpdateInput"]
): Promise<MissionCreation["Detail"]> {
	return api.patch<MissionCreation["Detail"]>(one(slug), input);
}

export async function deleteMission(slug: string): Promise<void> {
	await api.delete<undefined>(one(slug));
}

/** Copies a mission I can read into my own list, to edit it. */
export function forkMission(
	slug: string,
	input: MissionCreation["ForkInput"]
): Promise<MissionCreation["Detail"]> {
	return api.post<MissionCreation["Detail"]>(`${one(slug)}/fork`, input);
}
