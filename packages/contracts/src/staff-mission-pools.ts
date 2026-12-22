/**
 * Staff console: mission pools (`/api/servers/admin/mission-pools*`).
 *
 * A mission pool switches Mann vs. Machine missions on or off and says how
 * often the random pick takes them. It plays on every server, on the servers
 * of a template, or on single servers. A server starts from the pool for all
 * (every installed mission while there is none); the pool of its template goes
 * on top, then its own. No zod here: the web editor imports this file.
 */
import type { MissionTier, PoolMission } from "./staff-map-pools";
import { isPoolMap, isPoolMission } from "./staff-map-pools";

export const MISSION_POOL_NAME_MAX = 60;
export const MISSION_POOL_DESCRIPTION_MAX = 300;
/** Most missions in one pool. */
export const MISSION_POOL_ENTRIES_MAX = 3000;
/** Saved versions kept per pool, the newest ones. */
export const MISSION_POOL_VERSIONS_KEPT = 50;
/** `weight` of an entry: 1 (as often as any other) to this many times. */
export const MISSION_WEIGHT_MAX = 10;
/** Biggest mission file. */
export const MISSION_FILE_MAX_BYTES = 512 * 1024;
export const MISSION_LABEL_MAX = 80;

/**
 * Where a mission comes from: the old servers' missions (files that only the
 * game servers have), the Mission Maker, titan's game files, TF2 itself, or an
 * upload by staff.
 */
export const MISSION_SOURCES = [
	"archive",
	"maker",
	"repo",
	"stock",
	"upload",
] as const;
export type MissionSource = (typeof MISSION_SOURCES)[number];

/** One mission of the global list. */
export interface ServerMission extends PoolMission {
	/** The player who made it (Mission Maker); null for the others. */
	makerId: string | null;
	map: string;
	needsRafmod: boolean;
	/** Of the file titan serves; null when it ships with the servers. */
	sha256: string | null;
	source: MissionSource;
}

export interface MissionPoolEntry {
	map: string;
	/** Popfile without `.pop`. */
	mission: string;
	on: boolean;
	/** 1 to MISSION_WEIGHT_MAX. */
	weight: number;
}

/** A place a mission pool plays. */
export type MissionTarget =
	| { scope: "global" }
	| { scope: "server"; serverId: string }
	| { scope: "template"; templateId: string };

/** The pool layer a mission of a server's final list comes from. */
export const MISSION_ORIGINS = [
	"installed",
	"global",
	"template",
	"server",
] as const;
export type MissionOrigin = (typeof MISSION_ORIGINS)[number];

/** One mission of a server's final list. */
export interface FinalMission extends ServerMission {
	on: boolean;
	/** The last layer that says something about it. */
	origin: MissionOrigin;
	weight: number;
}

/** What a save stores. */
export interface MissionPoolContent {
	description: string;
	entries: MissionPoolEntry[];
	name: string;
}

/** Where a pool plays, as a whole. */
export interface MissionPoolPlaces {
	/** On every server; at most one pool. */
	forAll: boolean;
	serverIds: string[];
	templateIds: string[];
}

export interface MissionPoolSummary extends MissionPoolPlaces {
	description: string;
	entryCount: number;
	id: string;
	name: string;
	/** Entries that are on. */
	onCount: number;
	revision: number;
	updatedAt: string | null;
}

export interface MissionPool extends MissionPoolSummary {
	entries: MissionPoolEntry[];
}

export interface MissionPoolVersion {
	/** What the save changed, in words. */
	change: string;
	createdAt: string | null;
	entryCount: number;
	revision: number;
}

/** A place a pool can play, with the pool it has now. */
export interface MissionTargetRow {
	name: string;
	poolId: string | null;
	poolName: string | null;
	/** The servers it reaches. */
	serverIds: string[];
	target: MissionTarget;
}

/** What staff should know about a server's final list. */
export interface MissionWarning {
	/** `map`: a map this server does not play. */
	kind: "map";
	map: string;
	/** In words for staff. */
	text: string;
}

/** The missions one server plays, worked out from every pool that reaches it. */
export interface ServerMissionList {
	/** The maps of its map pool, lower case; null when it has no pool. */
	maps: string[] | null;
	missions: FinalMission[];
	/** Maps where nothing is left on: these play every installed mission. */
	nothingOn: string[];
	serverId: string;
	warnings: MissionWarning[];
}

/** One entry of a pool, whatever the case: a mission is in a pool once. */
export const missionKey = (name: string): string => name.toLowerCase();

export const missionTargetKey = (target: MissionTarget): string => {
	if (target.scope === "template") {
		return `template ${target.templateId}`;
	}
	return target.scope === "server" ? `server ${target.serverId}` : "global";
};

/** True when the mission file belongs to the map: `<map>` or `<map>_...`. */
export const isMissionOfMap = (mission: string, map: string): boolean => {
	const name = mission.toLowerCase();
	const start = map.toLowerCase();
	return name === start || name.startsWith(`${start}_`);
};

/** Why these entries cannot be saved, in words for staff; null when they can. */
export function missionEntriesProblem(
	entries: readonly MissionPoolEntry[]
): string | null {
	if (entries.length > MISSION_POOL_ENTRIES_MAX) {
		return `A mission pool holds ${MISSION_POOL_ENTRIES_MAX} missions at most`;
	}
	const seen = new Set<string>();
	for (const { map, mission, weight } of entries) {
		if (!isPoolMap(map)) {
			return `"${map}" is not a map name`;
		}
		if (!isPoolMission(mission)) {
			return `"${mission}" is not a mission name`;
		}
		if (!isMissionOfMap(mission, map)) {
			return `${mission} is not a mission of ${map}`;
		}
		if (
			!Number.isInteger(weight) ||
			weight < 1 ||
			weight > MISSION_WEIGHT_MAX
		) {
			return `The weight of ${mission} must be 1 to ${MISSION_WEIGHT_MAX}`;
		}
		if (seen.has(missionKey(mission))) {
			return `${mission} is in the pool twice`;
		}
		seen.add(missionKey(mission));
	}
	return null;
}

/** A mission that does not ship with the servers, before it is stored. */
export interface NewServerMission {
	label: string;
	/** The player who made it, by user id. */
	makerId: string | null;
	map: string;
	/** Popfile without `.pop`: `<map>_...`. */
	name: string;
	needsRafmod: boolean;
	/** The file as titan wrote it: plain ASCII. */
	popfile: string;
	source: "maker" | "upload";
	/** The review record it came from (titantf/titan#1490). */
	submissionId: string | null;
	tier: MissionTier;
	waves: number;
}

/** Printable ASCII, tabs and line ends. */
const ASCII_RE = /^[\t\n\r -~]*$/;

/** Why a mission cannot be stored, in words for staff; null when it can. */
export function newMissionProblem(mission: NewServerMission): string | null {
	const { label, map, name, popfile, waves } = mission;
	if (!(isPoolMap(map) && map.toLowerCase().startsWith("mvm_"))) {
		return `"${map}" is not a Mann vs. Machine map`;
	}
	// Stricter than the shipped ones: no space, and never the map's own name.
	if (!isPoolMap(name)) {
		return `"${name}" is not a mission name`;
	}
	if (
		name.toLowerCase() === map.toLowerCase() ||
		!isMissionOfMap(name, map) ||
		name.length === map.length + 1
	) {
		return `The mission name must start with ${map}_`;
	}
	if (!label.trim() || label.trim().length > MISSION_LABEL_MAX) {
		return `The shown name must have 1 to ${MISSION_LABEL_MAX} characters`;
	}
	if (!Number.isInteger(waves) || waves < 0) {
		return "The number of waves is not right";
	}
	if (!popfile.trim()) {
		return "The mission file is empty";
	}
	if (!ASCII_RE.test(popfile)) {
		return "The mission file may only have plain ASCII characters";
	}
	if (popfile.length > MISSION_FILE_MAX_BYTES) {
		return `The mission file is bigger than ${MISSION_FILE_MAX_BYTES / 1024} KB`;
	}
	return null;
}
