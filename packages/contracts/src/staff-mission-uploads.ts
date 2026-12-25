/**
 * Staff console: a mission file for a map the game servers already have
 * (`POST /api/servers/admin/mission-uploads`, titantf/titan#690). A mission
 * that comes with a new map goes in with that map (./staff-map-adds).
 *
 * The file name says which map it is for, so nobody has to pick one. No zod
 * here: the web page imports this file to check a file before it is sent.
 */
import { heldMap, heldMapMessage } from "./held-maps";
import { baseName, type NewMapFile } from "./staff-map-adds";
import { isMvmMap, isPoolMap, type MapPoolCatalog } from "./staff-map-pools";
import {
	isMissionOfMap,
	MISSION_FILE_MAX_BYTES,
	type MissionTarget,
	type ServerMission,
} from "./staff-mission-pools";

export const MISSION_UPLOADS_PATH = "/api/servers/admin/mission-uploads";
/**
 * The text goes as JSON, where a quote, a tab and a line end each take two
 * characters; the rest is for the name and the places.
 */
export const MISSION_UPLOAD_BODY_BYTES = 2 * MISSION_FILE_MAX_BYTES + 64 * 1024;
/** Most places one upload can go to. */
export const MISSION_UPLOAD_TARGETS_MAX = 50;

export interface MissionUploadBody {
	/** The name of the file, with `.pop`. */
	file: string;
	targets: MissionTarget[];
	text: string;
}

export interface MissionUploadResult {
	/** Places whose mission pool now has it on. */
	added: MissionTarget[];
	/** Places whose pool had it on before. */
	alreadyThere: MissionTarget[];
	mission: Pick<
		ServerMission,
		"label" | "map" | "name" | "needsRafmod" | "tier" | "waves"
	>;
}

export type MissionFilePlan =
	/** `mission` is the file name without `.pop`. */
	| { map: string; mission: string; problem: null }
	| { map: null; mission: null; problem: string };

const ARCHIVE_RE = /\.(?:7z|bz2|gz|rar|tar|vpk|xz|zip)$/u;
const POP_RE = /\.pop$/u;

/** The Mann vs. Machine maps a mission can be for, lower case. */
export const missionMaps = ({
	library,
	missionCounts,
}: Pick<MapPoolCatalog, "library" | "missionCounts">): string[] => [
	...new Set(
		[...library, ...Object.keys(missionCounts)]
			.map((map) => map.toLowerCase())
			.filter(isMvmMap)
	),
];

/** The map this mission is for: the longest name it starts with. */
export function mapOfMission(
	mission: string,
	maps: readonly string[]
): string | null {
	let found: string | null = null;
	for (const map of maps) {
		if (isMissionOfMap(mission, map) && map.length > (found?.length ?? 0)) {
			found = map;
		}
	}
	return found;
}

/** Why a file with this name and size cannot be a mission for these maps. */
function fileProblem(
	{ name, size }: NewMapFile,
	mission: string,
	map: string | null
): string | null {
	const clean = name.trim().toLowerCase();
	if (ARCHIVE_RE.test(clean)) {
		return `${name} is an archive. Unpack it and choose the .pop file`;
	}
	if (!POP_RE.test(clean)) {
		return `${name} is not a .pop file`;
	}
	if (!Number.isInteger(size) || size <= 0) {
		return `${name} is empty`;
	}
	if (size > MISSION_FILE_MAX_BYTES) {
		return `${name} is bigger than ${MISSION_FILE_MAX_BYTES / 1024} KB`;
	}
	if (!isPoolMap(mission)) {
		return `${name}: a mission name has letters, digits, _ . and -, up to 63 characters`;
	}
	if (!map) {
		return `None of our maps fits ${name}. The file name starts with the name of its map, such as mvm_bigrock_adv_example.pop. A map we do not have yet is added on the map library page, with its missions`;
	}
	if (mission.length <= map.length + 1) {
		return `${name} needs a name of its own, such as ${map}_adv_example.pop`;
	}
	const held = heldMap(map);
	return held ? `${map}: ${heldMapMessage(held)}` : null;
}

/** The map and the name of a mission file, or why it cannot be taken. */
export function planMissionFile(
	file: NewMapFile,
	maps: readonly string[]
): MissionFilePlan {
	const mission = baseName(file.name.trim().toLowerCase());
	const map = mapOfMission(mission, maps);
	const problem = fileProblem(file, mission, map);
	return problem || !map
		? { map: null, mission: null, problem: problem ?? "" }
		: { map, mission, problem: null };
}
