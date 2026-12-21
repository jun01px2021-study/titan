// MvM missions (the Mission Maker in Studio, #919): one mission as its .pop
// file, the very text the editor exports and reads back. List rows show the
// map, the wave count and whether it needs rafmod; the file itself comes with
// the full document only. The server stores the text as it is: the editor
// checks the mission, and the game server reads it.

import { z } from "zod";

import { type CreationTypes, defineCreationContract } from "./creation";

/** A map's file name, as `changelevel` takes it: mvm_decoy, mvm_ghost_town_rc2. */
export const MISSION_MAP_PATTERN = /^[A-Za-z0-9_.-]{1,64}$/;

/** Longest .pop text kept: big community missions with their templates fit. */
export const MISSION_POP_MAX_LENGTH = 200_000;

/** Most waves one mission may say it has. */
export const MISSION_MAX_WAVES = 100;

export const missionContract = defineCreationContract({
	body: {
		/** The whole .pop file, `#base` lines and rafmod keys included. */
		pop: z.string().min(1).max(MISSION_POP_MAX_LENGTH),
	},
	filters: {},
	kind: "mission",
	limits: { maxPerOwner: 100, maxRequestBytes: 256 * 1024 },
	path: "missions",
	preview: {
		map: z.string().regex(MISSION_MAP_PATTERN),
		/** Uses keys only the sigsegv-mvm (rafmod) extension reads. */
		needsRafmod: z.boolean(),
		schemaVersion: z.literal(1),
		waves: z.number().int().min(0).max(MISSION_MAX_WAVES),
	},
});

export type MissionCreation = CreationTypes<typeof missionContract>;
