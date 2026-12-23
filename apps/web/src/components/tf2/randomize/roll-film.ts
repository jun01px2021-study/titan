// The film tab's roll (#1660): a set, a class, a moment, a look, the camera
// and the light, each from what the tab itself offers, so every roll is a film
// a player could have picked by hand. The stage keeps his head in the frame
// and the camera out of the walls at any angle, lens and zoom; the zooms here
// stay where the rest of him reads too. No React here.

import {
	type ClipCategory,
	type ClipInfo,
	LOOK_IDS,
	type LookId,
	type MapInfo,
	type TfClass,
} from "@hype/tf-stage";

import type { Dice } from "@/lib/randomize/dice";

import { FILM_LIGHTS, type FilmLight } from "../sfm/sfm-light";
import { findStand, mapStands, STUDIO, type Stand } from "../sfm/sfm-sets";
import {
	ANGLES,
	clampZoom,
	type LensId,
	type ReelShot,
} from "../sfm/sfm-shots";

/** The parts in the call sheet's own order and words. */
export const FILM_PARTS = [
	{ id: "set", name: "Set" },
	{ id: "class", name: "Class" },
	{ id: "moment", name: "Moment" },
	{ id: "look", name: "Look" },
	{ id: "light", name: "Light" },
	{ id: "camera", name: "Camera" },
] as const;

export type FilmPart = (typeof FILM_PARTS)[number]["id"];

/** Where a rolled film may be shot. */
export const FILM_SETS = [
	{ id: "any", name: "Anywhere" },
	{ id: "maps", name: "TF2 maps" },
	{ id: "studio", name: "Studio" },
] as const;

export type FilmSets = (typeof FILM_SETS)[number]["id"];

/** Every choice of the call sheet a roll can change. */
export interface FilmChoices {
	clipName: string;
	cls: TfClass;
	light: FilmLight;
	look: LookId;
	reel: readonly ReelShot[];
	standId: string;
}

/** How often each kind of clip comes up. A partner taunt waits for someone,
 * and a film has one merc. */
const CLIP_SHARES: Readonly<Record<ClipCategory, number>> = {
	gesture: 2,
	move: 1,
	partner: 0,
	pose: 3,
	stance: 2,
	taunt: 5,
};

/** Moves made in the air or under water look broken on dry ground. */
const OFF_THE_GROUND = /^(airwalk|jump|swim)_/;

/** The clips a roll picks from: he is alone, on his feet. */
export function rollableClips(clips: readonly ClipInfo[]): ClipInfo[] {
	return clips.filter(
		({ category, name }) =>
			CLIP_SHARES[category] > 0 && !OFF_THE_GROUND.test(name)
	);
}

/** The list without what is on now, so a roll always changes something;
 * whole again where that leaves nothing. */
function others<T>(list: readonly T[], isNow: (item: T) => boolean) {
	const rest = list.filter((item) => !isNow(item));
	return rest.length > 0 ? rest : list;
}

/** The clip's kind first, then one of it: a class has forty moves and six
 * taunts, and the taunts are the fun. */
function rollClip(dice: Dice, clips: readonly ClipInfo[], now: string): string {
	const all = rollableClips(clips);
	if (all.length === 0) {
		return now;
	}
	const list = others(all, ({ name }) => name === now);
	const kinds = [...new Set(list.map(({ category }) => category))];
	const kind = dice.weighted(kinds, (id) => CLIP_SHARES[id]);
	return dice.pick(list.filter(({ category }) => category === kind)).name;
}

const STUDIO_SHARE = 0.25;

/** A map first, then a spot of it, so a map with six spots comes up no more
 * often than one with two. */
function rollStand(
	dice: Dice,
	maps: readonly MapInfo[],
	sets: FilmSets,
	now: string
): string {
	const isNow = (stand: Stand) => stand.id === now;
	const studio =
		maps.length === 0 ||
		sets === "studio" ||
		(sets === "any" && dice.chance(STUDIO_SHARE));
	if (studio) {
		return dice.pick(others(STUDIO, isNow)).id;
	}
	const spots = mapStands([dice.pick(maps)]);
	return dice.pick(others(spots, isNow)).id;
}

const OWN_LIGHT_SHARE = 0.5;

/** The set's own light half the time, else another one than it already has. */
function rollLight(dice: Dice, stand: Stand, now: FilmLight): FilmLight {
	if (now !== "own" && dice.chance(OWN_LIGHT_SHARE)) {
		return "own";
	}
	const lamps = FILM_LIGHTS.map(({ id }) => id).filter(
		(id) => id !== "own" && id !== stand.light && id !== now
	);
	return dice.pick(lamps);
}

/** From how far back to how close a shot of each angle stands. Closer than
 * this the frame is all hat; further back he is lost in the set. */
const ZOOMS: Readonly<Record<ReelShot["angle"], readonly [number, number]>> = {
	"close-up": [0.75, 1],
	front: [0.85, 1.5],
	high: [1, 1.6],
	"low-hero": [0.85, 1.3],
	side: [0.85, 1.5],
	"three-quarter": [0.85, 1.6],
	wide: [1, 1.7],
};

const LENS_SHARES: Readonly<Record<LensId, number>> = {
	long: 1,
	own: 3,
	wide: 1,
};
const LENS_IDS = Object.keys(LENS_SHARES) as LensId[];

/** One shot most of the time, else two or three. */
const REEL_SHARES: readonly { shots: number; share: number }[] = [
	{ share: 5, shots: 1 },
	{ share: 3, shots: 2 },
	{ share: 2, shots: 3 },
];

function rollReel(dice: Dice, now: readonly ReelShot[]): ReelShot[] {
	const { shots } = dice.weighted(REEL_SHARES, ({ share }) => share);
	const angles = dice.shuffle(ANGLES.map(({ id }) => id));
	// It opens on another angle than the film had.
	const first = angles.find((id) => id !== now[0]?.angle) ?? "three-quarter";
	const rest = angles.filter((id) => id !== first);
	return [first, ...rest].slice(0, shots).map((angle) => {
		const [far, close] = ZOOMS[angle];
		return {
			angle,
			hand: null,
			lens: dice.weighted(LENS_IDS, (id) => LENS_SHARES[id]),
			zoom: clampZoom(far + dice.next() * (close - far)),
		};
	});
}

/** The other classes in the order a roll tries them. A kept moment is one
 * not every class has, so the first may not do. */
export function rollCast(
	dice: Dice,
	now: TfClass,
	classes: readonly TfClass[]
): TfClass[] {
	return dice.shuffle(classes.filter((id) => id !== now));
}

/** The film after a roll of `parts`; every other choice stays. The class is
 * rolled before this (rollCast): `now.cls` is the one that plays, and `clips`
 * are its. */
export function rollFilm({
	clips,
	dice,
	maps,
	now,
	parts,
	sets,
}: {
	clips: readonly ClipInfo[];
	dice: Dice;
	maps: readonly MapInfo[];
	now: FilmChoices;
	parts: ReadonlySet<FilmPart>;
	sets: FilmSets;
}): FilmChoices {
	const standId = parts.has("set")
		? rollStand(dice, maps, sets, now.standId)
		: now.standId;
	return {
		clipName: parts.has("moment")
			? rollClip(dice, clips, now.clipName)
			: now.clipName,
		cls: now.cls,
		light: parts.has("light")
			? rollLight(dice, findStand(standId, maps), now.light)
			: now.light,
		look: parts.has("look")
			? dice.pick(LOOK_IDS.filter((id) => id !== now.look))
			: now.look,
		reel: parts.has("camera") ? rollReel(dice, now.reel) : now.reel,
		standId,
	};
}
