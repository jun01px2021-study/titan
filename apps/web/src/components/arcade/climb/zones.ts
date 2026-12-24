/**
 * Which real TF2 map the Climb stands in, and where. Each zone's map is
 * stood where placement.ts found that none of the run's tower or climber
 * touches it, and the next zone's map is made ready behind the one on show
 * long before the climber gets there (its file, placement, shaders and
 * textures), so the checkpoint only flips which map is drawn. While no
 * checked map is right for where the climber is (a new free run's first
 * frames, a slow link), the map is hidden rather than clipped into. A map
 * that did not load is asked for again after a pause (retry.ts); the climb
 * itself never waits for one.
 */

import {
	type Course,
	ZONES,
	type Zone,
	zoneIndex,
} from "@hype/contracts/climb-engine";
import type { PlayPlace, PlayStage } from "@hype/tf-stage";
import {
	type Clearance,
	fetchClearance,
	MissingClearance,
	type Vec3,
	wayHit,
} from "./clearance";
import {
	type Placement,
	type PlacementFrame,
	placementFrame,
	placeNow,
	searchPlacement,
	toMap,
	zoneFoot,
} from "./placement";
import { createRetry } from "./retry";
import type { Game } from "./scene";

/** The map on show and how it stands. */
export interface LiveZone {
	frame: PlacementFrame;
	grid: Clearance;
	index: number;
	seed: number;
	/** Towards the sun, in map space; null when the map has no sun. */
	toSun: Vec3 | null;
}

export interface Zones {
	dispose: () => void;
	/** The map on show, when it is right for the climber's floor. */
	live: (g: Game) => LiveZone | null;
	/** How much of the sun reaches a climber standing at `feet` (stage). */
	sunReach: (feet: Vec3) => number;
	sync: (g: Game) => void;
}

/** Heights over the feet the sun is looked for from (map-set.ts too). */
const SUN_CHECKS = [0.9, 1.6] as const;
const SUN_REACH = 400;
/** A placement search runs this long in one idle slice, in ms. */
const SEARCH_SLICE_MS = 6;

function onIdle(run: () => void) {
	if (typeof requestIdleCallback === "function") {
		requestIdleCallback(run, { timeout: 250 });
	} else {
		setTimeout(run, 16);
	}
}

/** Runs a placement search a slice at a time in idle time. */
function searchIdle(
	grid: Clearance,
	course: Course,
	zone: number
): Promise<Placement> {
	const search = searchPlacement(grid, course, zone);
	return new Promise((resolve, reject) => {
		const slice = () => {
			try {
				const end = performance.now() + SEARCH_SLICE_MS;
				for (;;) {
					const step = search.next();
					if (step.done) {
						resolve(step.value);
						return;
					}
					if (performance.now() > end) {
						break;
					}
				}
				onIdle(slice);
			} catch (error) {
				reject(error);
			}
		};
		onIdle(slice);
	});
}

/** The floors a zone's checked map may be on show under: from its first
 * floor to the next zone's first (the floors drawn above then are the
 * ones placement.ts checked too). */
function covers(zone: number, floor: number): boolean {
	const next = ZONES[zone + 1];
	return floor >= (ZONES[zone] as Zone).from && (!next || floor <= next.from);
}

export function createZones(
	stage: PlayStage,
	onLoading: (done: number | null) => void,
	onFailed: (error: unknown) => void,
	/** Where a map's grid comes from, and the clock the retries go by. */
	{
		fetchGrid = fetchClearance,
		now,
	}: {
		fetchGrid?: (map: string) => Promise<Clearance>;
		now?: () => number;
	} = {}
): Zones {
	const grids = new Map<string, Promise<Clearance>>();
	const loaded = new Map<string, Clearance>();
	const placements = new Map<string, Promise<Placement>>();
	const suns = new Map<string, Vec3 | null>();
	const showAgain = createRetry(now);
	const aheadAgain = createRetry(now);
	let live: LiveZone | null = null;
	/** The zone and course on show or being put on show. */
	let target = "";
	/** The zone and course stood up hidden, ready or on its way. */
	let ahead = "";
	let token = 0;
	let gone = false;
	/** The course whose later zones are being placed ahead. */
	let planned: number | null = null;

	const keyOf = (course: Course, zone: number) => `${course.seed}:${zone}`;

	function gridOf(map: string): Promise<Clearance> {
		let grid = grids.get(map);
		if (!grid) {
			grid = fetchGrid(map).then((made) => {
				loaded.set(map, made);
				return made;
			});
			grid.catch(() => grids.delete(map));
			grids.set(map, grid);
		}
		return grid;
	}

	async function sunOf(map: string): Promise<Vec3 | null> {
		if (!suns.has(map)) {
			const info = (await stage.maps()).find((entry) => entry.id === map);
			if (!info) {
				return null;
			}
			const way = info.sun.direction;
			const length = Math.hypot(...way);
			suns.set(
				map,
				length > 0
					? [-way[0] / length, -way[1] / length, -way[2] / length]
					: null
			);
		}
		return suns.get(map) ?? null;
	}

	/** A zone's placement for a run. A run's first zone is found at once
	 * when its map's grid is here (the run is starting on it); the others in
	 * idle time, long before they are needed. */
	function placementOf(course: Course, zone: number): Promise<Placement> {
		const key = keyOf(course, zone);
		let found = placements.get(key);
		if (!found) {
			const { map } = ZONES[zone] as Zone;
			const grid = loaded.get(map);
			found =
				grid && zone === 0
					? Promise.resolve(placeNow(grid, course, zone))
					: gridOf(map).then((g) => searchIdle(g, course, zone));
			found.catch(() => placements.delete(key));
			placements.set(key, found);
		}
		return found;
	}

	/** Places every later zone of a course in idle time, one after another,
	 * from its first frame (the ready screen for a daily tower), so each is
	 * long done when its map is stood up behind the one on show. Another
	 * course stops the chain and drops the old course's placements. */
	function planAhead(course: Course) {
		if (planned === course.seed) {
			return;
		}
		planned = course.seed;
		for (const key of placements.keys()) {
			if (!key.startsWith(`${course.seed}:`)) {
				placements.delete(key);
			}
		}
		let chain: Promise<unknown> = Promise.resolve();
		for (let zone = 1; zone < ZONES.length; zone += 1) {
			chain = chain
				.then(() =>
					planned === course.seed && !gone ? placementOf(course, zone) : null
				)
				.catch(() => null);
		}
	}

	async function placeOf(course: Course, zone: number) {
		const info = ZONES[zone] as Zone;
		const [grid, placement, toSun] = await Promise.all([
			gridOf(info.map),
			placementOf(course, zone),
			sunOf(info.map),
		]);
		const where: PlayPlace = {
			id: info.map,
			stand: {
				facing: placement.facing,
				position: [...placement.position] as [number, number, number],
			},
		};
		return {
			at: zoneFoot(course, info),
			frame: placementFrame(placement, course, info),
			grid,
			toSun,
			where,
		};
	}

	async function show(course: Course, zone: number, key: string) {
		token += 1;
		const mine = token;
		const quiet = ahead === key;
		if (!quiet) {
			onLoading(0);
		}
		const place = await placeOf(course, zone);
		if (mine !== token || gone) {
			return;
		}
		const problem = await stage.showMap(place.where, place.at, (done) => {
			if (mine === token && !quiet) {
				onLoading(done);
			}
		});
		if (mine !== token || gone) {
			return;
		}
		if (problem) {
			throw new Error(problem);
		}
		showAgain.clear(key);
		if (ahead === key) {
			ahead = "";
		}
		live = {
			frame: place.frame,
			grid: place.grid,
			index: zone,
			seed: course.seed,
			toSun: place.toSun,
		};
		onLoading(null);
	}

	/** Stands the map the climber needs next up behind the one on show: the
	 * next zone while he climbs, the first zone once the run is over. */
	function prepareAhead(g: Game) {
		if (!live || target !== keyOf(g.course, live.index)) {
			return;
		}
		const next = g.run.alive ? live.index + 1 : 0;
		if (next === live.index || !ZONES[next]) {
			return;
		}
		const key = keyOf(g.course, next);
		if (ahead === key || !aheadAgain.due(key)) {
			return;
		}
		ahead = key;
		const { course } = g;
		placeOf(course, next)
			.then((place) =>
				ahead === key && !gone ? stage.prepareMap(place.where, place.at) : null
			)
			.then((problem) => {
				if (problem) {
					throw new Error(problem);
				}
			})
			.catch((error: unknown) => {
				aheadAgain.failed(key, error instanceof MissingClearance);
				if (ahead === key) {
					ahead = "";
				}
			});
	}

	function sync(g: Game) {
		// Once the run is lost the map stays (a fall's end was found in it)
		// until the next run starts.
		const want =
			g.run.alive || g.phase === "ready"
				? zoneIndex(g.run.floor)
				: (live?.index ?? 0);
		const key = keyOf(g.course, want);
		if (key !== target && showAgain.due(key)) {
			target = key;
			show(g.course, want, key).catch((error: unknown) => {
				if (target !== key || gone) {
					return;
				}
				showAgain.failed(key, error instanceof MissingClearance);
				target = "";
				if (ahead === key) {
					ahead = "";
				}
				onFailed(error);
			});
		}
		planAhead(g.course);
		prepareAhead(g);
		const map = stage.liveMap();
		if (map) {
			map.visible = liveFor(g) !== null;
		}
	}

	function liveFor(g: Game): LiveZone | null {
		if (
			!live ||
			live.seed !== g.course.seed ||
			!covers(live.index, g.run.floor)
		) {
			return null;
		}
		return live;
	}

	function sunReach(feet: Vec3): number {
		if (!live?.toSun) {
			return 1;
		}
		const { frame, grid, toSun } = live;
		let lit = 0;
		for (const height of SUN_CHECKS) {
			const from = toMap(frame, [feet[0], feet[1] + height, feet[2]]);
			const to: Vec3 = [
				from[0] + toSun[0] * SUN_REACH,
				from[1] + toSun[1] * SUN_REACH,
				from[2] + toSun[2] * SUN_REACH,
			];
			lit += wayHit(grid, from, to) === null ? 1 : 0;
		}
		return lit / SUN_CHECKS.length;
	}

	return {
		dispose() {
			gone = true;
			token += 1;
		},
		live: liveFor,
		sunReach,
		sync,
	};
}
