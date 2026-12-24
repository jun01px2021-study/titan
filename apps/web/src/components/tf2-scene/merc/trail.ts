/**
 * The Titan+ sprite trail as the game draws it, with no three.js in here.
 *
 * titan-plus/trail.sp spawns an env_spritetrail on the player: lifetime 3.0,
 * startwidth 15, endwidth 6, 10 units over his feet, renderamt 255, render
 * mode 1 (the texture tinted by the colour, alpha blended) and one of three
 * sprites. Source's SpriteTrail.cpp then:
 * - adds a point when the trail has moved more than 2 units since the last
 *   one, at most once every lifetime / 256 seconds, keeping 256 points;
 * - draws the newest point at the player's current place, then each point
 *   at width Lerp(life, endwidth, startwidth) and alpha renderamt * life,
 *   life being the share of its lifetime left (1 new, 0 at its end);
 * - drops a point once its lifetime is over.
 * The texture runs across the width (u 0 to 1). Along the length every
 * point's v is 0: env_spritetrail never sets a texture resolution, so the
 * sprite's top edge is stretched along the whole trail.
 */

import { paintTintAt } from "@hype/contracts/item-paint";

/** One Hammer unit in metres, the stage's unit. */
export const HAMMER_METRES = 0.0254;

export function hammerToMetres(units: number): number {
	return units * HAMMER_METRES;
}

/** trail.sp's env_spritetrail key values and SpriteTrail.cpp's limits. */
export const TRAIL = {
	endWidth: 6,
	/** Seconds a point lives. */
	lifetime: 3,
	/** SpriteTrail.cpp MAX_SPRITE_TRAIL_POINTS. */
	maxPoints: 256,
	/** A new point needs this many units from the last (DistToSqr > 4). */
	minStep: 2,
	renderAmount: 255,
	/** Units over the player's feet (origin z + 10). */
	rise: 10,
	startWidth: 15,
} as const;

export type TrailType = 0 | 1 | 2 | 3;

/**
 * What the player picked: `!ctrail` type and `!ctc` colour. A Trail item
 * sets `sprite` instead: its own sprite, drawn as an item trail
 * (ITEM_TRAIL), with the type and colour unused.
 */
export interface TrailLook {
	color: string;
	/** A Trail item's sprite URL (the item's picture is its base texture). */
	sprite?: string | null;
	/** The paint of a Trail item (#309): one colour, or a gradient that moves. */
	tint?: string | null;
	type: TrailType;
}

/** How the env_spritetrail is set up, where the two plugins differ. */
export interface TrailSpec {
	/** Render mode 5 (added on top) instead of 1 (alpha blended). */
	additive: boolean;
	/** Seconds a point lives. */
	lifetime: number;
	/** m_flTextureRes: v grows by this much per unit along the trail. */
	textureRes: number;
}

/** titan-plus/trail.sp (see the top of this file). */
export const PLUS_TRAIL: TrailSpec = {
	additive: false,
	lifetime: TRAIL.lifetime,
	textureRes: 0,
};

/**
 * titan-effects/trail.sp, a Trail item: lifetime 1.0, the same widths and
 * height, render colour white or its paint (#309), render mode 5, and m_flTextureRes 0.05, so
 * the sprite repeats every 20 units along the trail. SpriteTrail.cpp gives
 * each new point the last point's v plus the distance times the resolution.
 */
export const ITEM_TRAIL: TrailSpec = {
	additive: true,
	lifetime: 1,
	textureRes: 0.05,
};

export const trailSpec = (look: TrailLook): TrailSpec =>
	look.sprite ? ITEM_TRAIL : PLUS_TRAIL;

/** The colour the sprite is tinted with at `time` seconds: an item trail's is
 * its paint's, white without one. */
export const lookRgb = (
	look: TrailLook,
	time = 0
): readonly [number, number, number] =>
	look.sprite ? paintTintAt(look.tint, time) : trailRgb(look.color);

/** The sprite the trail draws, or null when there is no trail. */
export function lookSprite(look: TrailLook): string | null {
	if (look.sprite) {
		return look.sprite;
	}
	return hasTrail(look.type) ? spriteUrl(look.type) : null;
}

/** trail.sp g_sTrailTypes, by type. */
export const TRAIL_TYPE_NAMES = [
	"Disable",
	"Solid",
	"Thick Outline",
	"Thin Outline",
] as const;

/** trail.sp g_sTrailSprites: materials/sprites/<name>.vmt, its base texture
 * converted to WebP under public/hud/tf2/sprites. */
export const TRAIL_SPRITES = {
	1: "spotlight",
	2: "laser",
	3: "laserbeam",
} as const satisfies Record<Exclude<TrailType, 0>, string>;

export function spriteUrl(type: Exclude<TrailType, 0>): string {
	return `/hud/tf2/sprites/${TRAIL_SPRITES[type]}.webp`;
}

const HEX = /^[0-9a-f]{1,6}$/iu;
const HASH = /^#/u;

/**
 * The colour the game tints the trail with, as 0 to 255 channels:
 * Plus_HexToRgb reads up to six hex digits as a number, and an empty or
 * invalid value is white. A leading "#" is the site's and is dropped.
 */
export function trailRgb(color: string): [number, number, number] {
	const hex = color.trim().replace(HASH, "");
	const value = HEX.test(hex) ? Number.parseInt(hex, 16) : 0xff_ff_ff;
	// biome-ignore lint/suspicious/noBitwiseOperators: the game splits the number into channels with shifts
	return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
}

/** The colour as "#RRGGBB", as the game draws it. */
export function trailHex(color: string): string {
	return `#${trailRgb(color)
		.map((channel) => channel.toString(16).padStart(2, "0"))
		.join("")
		.toUpperCase()}`;
}

/** True when the game would draw a trail of this type. */
export function hasTrail(type: TrailType): type is Exclude<TrailType, 0> {
	return type > 0;
}

/** The share of a point's lifetime left at `now`, 0 to 1. */
export function lifeLeft(
	dieTime: number,
	now: number,
	lifetime: number = TRAIL.lifetime
): number {
	return Math.min(1, Math.max(0, (dieTime - now) / lifetime));
}

/** A point's width in units: Lerp(life, endwidth, startwidth). */
export function widthAt(life: number): number {
	return TRAIL.endWidth + (TRAIL.startWidth - TRAIL.endWidth) * life;
}

/** A point's alpha, 0 to 1: renderamt / 255 times its life left. */
export function alphaAt(life: number): number {
	return (TRAIL.renderAmount / 255) * life;
}

/** One point of the trail, in stage space (metres), when it dies, and its
 * texture v (0 unless the trail sets a texture resolution). */
export interface TrailPoint {
	dieTime: number;
	v: number;
	x: number;
	y: number;
	z: number;
}

export interface TrailState {
	/** No new point before this time (seconds). */
	nextUpdate: number;
	/** Oldest first. */
	points: TrailPoint[];
}

export function createTrailState(): TrailState {
	return { nextUpdate: Number.NEGATIVE_INFINITY, points: [] };
}

type Vec3 = readonly [number, number, number];

/** The v of a point at `at` after `last` (SpriteTrail.cpp UpdateTrail). */
export function nextV(
	last: TrailPoint | undefined,
	at: Vec3,
	textureRes: number
): number {
	if (!last || textureRes <= 0) {
		return 0;
	}
	const metres = Math.hypot(last.x - at[0], last.y - at[1], last.z - at[2]);
	return last.v + (metres / HAMMER_METRES) * textureRes;
}

/**
 * Moves the trail on to `now` with its head at `head` (metres): drops the
 * points whose lifetime is over, then adds one where SpriteTrail.cpp's
 * UpdateTrail would.
 */
export function stepTrail(
	state: TrailState,
	head: Vec3,
	now: number,
	spec: TrailSpec = PLUS_TRAIL
): void {
	const { points } = state;
	let dead = 0;
	while (dead < points.length && (points[dead] as TrailPoint).dieTime <= now) {
		dead += 1;
	}
	if (dead > 0) {
		points.splice(0, dead);
	}
	if (now < state.nextUpdate) {
		return;
	}
	const last = points.at(-1);
	const step = hammerToMetres(TRAIL.minStep);
	const far =
		!last ||
		(last.x - head[0]) ** 2 +
			(last.y - head[1]) ** 2 +
			(last.z - head[2]) ** 2 >
			step * step;
	if (far) {
		if (points.length >= TRAIL.maxPoints) {
			points.shift();
		}
		points.push({
			dieTime: now + spec.lifetime,
			v: nextV(last, head, spec.textureRes),
			x: head[0],
			y: head[1],
			z: head[2],
		});
	}
	state.nextUpdate = now + spec.lifetime / TRAIL.maxPoints;
}

const CLASS_NAMES: Record<string, string> = {
	demoman: "Demoman",
	engineer: "Engineer",
	heavy: "Heavy",
	medic: "Medic",
	pyro: "Pyro",
	scout: "Scout",
	sniper: "Sniper",
	soldier: "Soldier",
	spy: "Spy",
};

/** What the scene shows, for screen readers. */
export function trailLabel(cls: string, look: TrailLook): string {
	const who = CLASS_NAMES[cls] ?? cls;
	if (look.sprite) {
		return `${who} running with the trail`;
	}
	if (!hasTrail(look.type)) {
		return `${who} running with no trail`;
	}
	return `${who} running with a ${TRAIL_TYPE_NAMES[look.type]} trail in ${trailHex(look.color)}`;
}
