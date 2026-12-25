/**
 * Maps the owner and co-admins of a sponsored server upload
 * (`/api/servers/sponsored/:id/maps*`, titantf/titan#672): a .bsp with its
 * .nav. Staff approve or refuse each one
 * (`/api/servers/admin/sponsored-maps*`); an approved map then goes the way of
 * every map staff add (./staff-map-adds). No zod here: the web pages import
 * this file to check the files before anything is sent.
 */
import type { SponsoredRole } from "./sponsored-server-panel";
import {
	type MapAddFile,
	type MapAddUpload,
	type MapFilePlan,
	type NewMapFile,
	planMapFiles,
} from "./staff-map-adds";
import type { StaffServerPlace } from "./staff-server-place";

export const SPONSORED_MAP_REVIEW_PATH = "/api/servers/admin/sponsored-maps";
/** One path for every part, so the API can let it take a bigger body. */
export const SPONSORED_MAP_PARTS_PATH = "/api/servers/sponsored/map-part";

const MB = 1024 * 1024;
/** Biggest file of each kind. Smaller than for staff. */
export const SPONSORED_MAP_MAX_MB = { bsp: 512, nav: 32 } as const;
/** A map and its navigation mesh. */
export const SPONSORED_MAP_FILES_MAX = 2;
/** Most maps of one server that are on their way or wait for staff. */
export const SPONSORED_MAPS_OPEN_MAX = 3;
/**
 * Days to finish an upload and to decide on it. One less than the parts are
 * kept (`MAP_PARTS_KEPT_DAYS`): an approved map still has to be copied.
 */
export const SPONSORED_MAP_OPEN_DAYS = 6;
export const SPONSORED_MAP_REASON_MIN = 3;
export const SPONSORED_MAP_REASON_MAX = 500;

/**
 * uploading: its files are on their way. checking: every byte is read once.
 * waiting: staff decide.
 */
export const SPONSORED_MAP_OPEN_STATES = [
	"uploading",
	"checking",
	"waiting",
] as const;
export const SPONSORED_MAP_STATES = [
	...SPONSORED_MAP_OPEN_STATES,
	"approved",
	"refused",
] as const;
export type SponsoredMapState = (typeof SPONSORED_MAP_STATES)[number];

/** `expired`: nobody decided while the files were kept. */
export const SPONSORED_MAP_SHOWN_STATES = [
	...SPONSORED_MAP_STATES,
	"expired",
] as const;
export type SponsoredMapShownState =
	(typeof SPONSORED_MAP_SHOWN_STATES)[number];

/**
 * How far an approved map is. later: the server was off, it gets the map the
 * first time it is played. stuck: staff see why. stopped: staff stopped it.
 */
export const SPONSORED_MAP_ROLLOUTS = [
	"adding",
	"done",
	"later",
	"stopped",
	"stuck",
] as const;
export type SponsoredMapRollout = (typeof SPONSORED_MAP_ROLLOUTS)[number];

export interface SponsoredMap {
	createdAt: string;
	decidedAt: string | null;
	files: MapAddFile[];
	id: string;
	map: string;
	/** Why it was refused; "" otherwise. */
	reason: string;
	/** Of an approved map; null before. */
	rollout: SponsoredMapRollout | null;
	state: SponsoredMapShownState;
	submittedAt: string | null;
	/** Null once the files were handed in. */
	upload: MapAddUpload | null;
	uploadedBy: string;
}

export interface SponsoredMapList {
	/** Newest first. */
	items: SponsoredMap[];
	/** False while the API server has no storage for maps. */
	ready: boolean;
}

/** A map as staff see it. */
export interface SponsoredMapReview {
	decidedAt: string | null;
	/** Who decided; "" while open, and for one the file check refused. */
	decidedBy: string;
	files: MapAddFile[];
	id: string;
	map: string;
	reason: string;
	/** Null when the server is no longer in the registry. */
	server: (StaffServerPlace & { id: string }) | null;
	state: SponsoredMapShownState;
	submittedAt: string | null;
	uploadedBy: { name: string; role: SponsoredRole; steamId: string };
}

export interface SponsoredMapReviewList {
	/** Those that wait, oldest first, then the last ones decided. */
	items: SponsoredMapReview[];
}

export const isOpenSponsoredMap = (state: SponsoredMapShownState): boolean =>
	(SPONSORED_MAP_OPEN_STATES as readonly string[]).includes(state);

const POP_RE = /\.pop$/iu;

/** The files of one map, checked by name and size before anything is sent. */
export function planSponsoredMap(input: readonly NewMapFile[]): MapFilePlan {
	const mission = input.find((file) => POP_RE.test(file.name.trim()));
	if (mission) {
		return {
			files: [],
			map: "",
			problem: `${mission.name} is a mission. Send only the map: its .bsp and its .nav file`,
		};
	}
	const plan = planMapFiles(input);
	if (plan.problem !== null) {
		return plan;
	}
	for (const { kind, name, size } of plan.files) {
		const max = SPONSORED_MAP_MAX_MB[kind === "nav" ? "nav" : "bsp"];
		if (size > max * MB) {
			return {
				files: [],
				map: plan.map,
				problem: `${name} is bigger than ${max} MB`,
			};
		}
	}
	return plan;
}
