import { describe, expect, test } from "bun:test";
import {
	type ClassCatalog,
	type ClipCategory,
	type ClipInfo,
	keepInFrame,
	LIGHT_IDS,
	LOOK_IDS,
	type MapInfo,
	parseScene,
	presetShot,
	type Shot,
	TF_CLASSES,
	type Vec3,
	zoomed,
} from "@hype/tf-stage";

import { makeDice } from "@/lib/randomize/dice";

import { ON_THE_SPOT } from "../sfm/sfm-mark";
import { filmSeconds, sheetScene } from "../sfm/sfm-scene";
import { findStand, mapStands, STUDIO } from "../sfm/sfm-sets";
import { freshShot, shotKey } from "../sfm/sfm-shots";
import {
	FILM_PARTS,
	type FilmChoices,
	type FilmPart,
	type FilmSets,
	rollableClips,
	rollCast,
	rollFilm,
} from "./roll-film";

const SEEDS = Array.from({ length: 300 }, (_, seed) => seed);
const ALL = new Set<FilmPart>(FILM_PARTS.map(({ id }) => id));

const clip = (category: ClipCategory, name: string): ClipInfo => ({
	category,
	length: 3,
	loop: category !== "taunt",
	name,
	title: name,
});
const CLIPS = [
	clip("stance", "stand_primary"),
	clip("stance", "crouch_melee"),
	clip("move", "run_primary"),
	clip("move", "swim_melee"),
	clip("move", "jump_float_primary"),
	clip("move", "airwalk_melee"),
	clip("gesture", "cheer_primary"),
	clip("taunt", "conga"),
	clip("taunt", "kazotsky_kick"),
	clip("partner", "high_five_wait"),
	clip("pose", "proud"),
	clip("pose", "winner"),
];

const map = (id: string, spots: readonly string[]): MapInfo =>
	({
		ambient: "#c8cae6",
		bytes: 1,
		file: `${id}.glb`,
		id,
		name: id,
		spots: spots.map((spot) => ({
			facing: 0,
			id: spot,
			name: spot,
			position: [0, 0, 0],
		})),
		sun: { color: "#ffffff", direction: [0, -1, 0] },
		unit: 0.0254,
	}) as MapInfo;
const MAPS = [
	map("ctf_2fort", ["bridge", "red-spawn", "blu-spawn"]),
	map("cp_well", ["red-spawn", "blu-spawn"]),
];
const STANDS = [...mapStands(MAPS), ...STUDIO].map(({ id }) => id);

const START: FilmChoices = {
	clipName: "proud",
	cls: "heavy",
	light: "own",
	look: "team",
	reel: [freshShot("three-quarter")],
	standId: "ctf_2fort/bridge",
};

const roll = (
	seed: number,
	{
		maps = MAPS,
		now = START,
		parts = ALL,
		sets = "any",
	}: {
		maps?: readonly MapInfo[];
		now?: FilmChoices;
		parts?: ReadonlySet<FilmPart>;
		sets?: FilmSets;
	} = {}
) => rollFilm({ clips: CLIPS, dice: makeDice(seed), maps, now, parts, sets });

const minus = (a: Vec3, b: Vec3): Vec3 => [
	a[0] - b[0],
	a[1] - b[1],
	a[2] - b[2],
];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: Vec3): Vec3 => {
	const long = Math.hypot(...a);
	return [a[0] / long, a[1] / long, a[2] / long];
};
const cross = (a: Vec3, b: Vec3): Vec3 => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0],
];

/** Where a point is in the picture: -1 to 1 across and up. */
function inPicture(shot: Shot, point: Vec3, aspect: number) {
	const forward = unit(minus(shot.target, shot.position));
	const right = unit(cross(forward, [0, 1, 0]));
	const up = cross(right, forward);
	const away = minus(point, shot.position);
	const tall = Math.tan((shot.fov * Math.PI) / 360) * dot(away, forward);
	return {
		across: dot(away, right) / (tall * aspect),
		depth: dot(away, forward),
		up: dot(away, up) / tall,
	};
}

describe("a rolled film", () => {
	test("holds only what the tab offers", () => {
		const names = CLIPS.map(({ name }) => name);
		for (const seed of SEEDS) {
			const film = roll(seed);
			expect(STANDS).toContain(film.standId);
			expect(names).toContain(film.clipName);
			expect(LOOK_IDS).toContain(film.look);
			expect(film.reel.length).toBeGreaterThanOrEqual(1);
			expect(film.reel.length).toBeLessThanOrEqual(3);
			expect(new Set(film.reel.map(({ angle }) => angle)).size).toBe(
				film.reel.length
			);
		}
	});

	test("changes every part that was rolled, twenty times in a row", () => {
		let now = START;
		for (const seed of SEEDS.slice(0, 20)) {
			const next = roll(seed, { now });
			expect(next.standId).not.toBe(now.standId);
			expect(next.clipName).not.toBe(now.clipName);
			expect(next.look).not.toBe(now.look);
			expect(next.light).not.toBe(now.light);
			expect(next.reel[0]?.angle).not.toBe(now.reel[0]?.angle);
			now = next;
		}
	});

	test("keeps the parts that were not rolled", () => {
		const keys = {
			camera: "reel",
			class: "cls",
			light: "light",
			look: "look",
			moment: "clipName",
			set: "standId",
		} as const;
		for (const { id } of FILM_PARTS) {
			for (const seed of SEEDS.slice(0, 40)) {
				const next = roll(seed, { parts: new Set([id]) });
				for (const part of FILM_PARTS) {
					if (part.id !== id) {
						expect(next[keys[part.id]]).toBe(START[keys[part.id]]);
					}
				}
			}
		}
	});

	test("is one merc on his feet: no partner taunt, no swimming", () => {
		expect(rollableClips(CLIPS).map(({ name }) => name)).toEqual([
			"stand_primary",
			"crouch_melee",
			"run_primary",
			"cheer_primary",
			"conga",
			"kazotsky_kick",
			"proud",
			"winner",
		]);
	});

	test("is shot where the maker asked", () => {
		const studio = STUDIO.map(({ id }) => id);
		for (const seed of SEEDS) {
			expect(studio).toContain(roll(seed, { sets: "studio" }).standId);
			expect(studio).not.toContain(roll(seed, { sets: "maps" }).standId);
			// With no maps to load, the studio is what there is.
			expect(studio).toContain(roll(seed, { maps: [], sets: "maps" }).standId);
		}
	});

	test("never lays a light over a set that has it already", () => {
		for (const seed of SEEDS) {
			const film = roll(seed);
			expect(film.light).not.toBe(findStand(film.standId, MAPS).light);
		}
	});

	test("is a scene the stage takes", () => {
		const catalog = { items: [] } as unknown as ClassCatalog;
		for (const seed of SEEDS) {
			const film = roll(seed);
			const scene = parseScene(
				sheetScene(
					{
						clip: CLIPS.find(({ name }) => name === film.clipName),
						cls: film.cls,
						effect: "",
						gaze: null,
						held: "primary",
						kit: {},
						light: film.light,
						look: film.look,
						mark: ON_THE_SPOT,
						reel: film.reel,
						stand: findStand(film.standId, MAPS),
					},
					catalog
				)
			);
			expect(LIGHT_IDS).toContain(scene.lighting);
			// Second 0, the poster, is the moment itself.
			expect(scene.mercs[0]?.blend).toBe(0);
			expect(scene.camera.path).toHaveLength(film.reel.length);
			expect(scene.duration).toBeGreaterThanOrEqual(
				filmSeconds(undefined, film.reel.length) > 5 ? 6 : 2
			);
		}
	});

	// The stage's own steps (resolvePath), on a merc of a short and a tall
	// class: his whole head and his chest are in the picture.
	test("keeps his head and chest in the frame, wide and square", () => {
		for (const seed of SEEDS) {
			for (const height of [1.6, 2.1]) {
				for (const aspect of [16 / 9, 4 / 3, 1]) {
					const head: Vec3[] = [
						[0, height, 0],
						[0, height * 0.85, 0.1],
					];
					for (const shot of roll(seed).reel) {
						const key = shotKey(shot, "set", ON_THE_SPOT, 0);
						const framed = zoomed(
							presetShot(
								shot.angle,
								{ center: [0, 0, 0], height, width: 0.9 },
								aspect
							),
							key.zoom ?? 1
						);
						const seen = keepInFrame(
							{ ...framed, fov: key.fov ?? framed.fov },
							head,
							aspect
						);
						for (const point of [...head, [0, height * 0.75, 0] as Vec3]) {
							const at = inPicture(seen, point, aspect);
							expect(at.depth).toBeGreaterThan(0.4);
							expect(Math.abs(at.across)).toBeLessThan(1);
							expect(Math.abs(at.up)).toBeLessThan(1);
						}
					}
				}
			}
		}
	});
});

test("the cast is every other class, in any order", () => {
	for (const seed of SEEDS.slice(0, 30)) {
		const cast = rollCast(makeDice(seed), "heavy", TF_CLASSES);
		expect([...cast, "heavy"].sort()).toEqual([...TF_CLASSES].sort());
	}
});
