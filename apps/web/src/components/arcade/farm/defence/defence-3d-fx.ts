/**
 * Farm defence in 3D: what flies, flashes and bursts. The pictures are TF2's
 * own particles (the farm's and Fort Fortune's fx folders), the rockets, jars,
 * scrap and robot pieces its models (defence-3d-flyers.ts), the streaks of
 * bullets defence-3d-tracers.ts. Everything is in field space, in metres.
 */
import type { StageKit } from "@hype/tf-stage";
import type * as Three from "three";

import { createFlyers } from "./defence-3d-flyers";
import type { ShapeStock } from "./defence-3d-shapes";
import { FLYING, PUMPKIN_PIECES } from "./defence-3d-spec";
import { createSprites, type Sprites, softGlow } from "./defence-3d-sprites";
import { createTracers } from "./defence-3d-tracers";

type Point = Three.Vector3;

const FX = "/arcade/fortune/fx";
const FARM_FX = "/arcade/farm/tf2/fx";

/** The picture sheets: file, columns, rows, how many play and how many of them
 * can show at once. */
const SHEETS = {
	drip: [`${FARM_FX}/drip.webp`, 1, 1, 1, 60, false],
	dust: [`${FARM_FX}/dust.webp`, 1, 1, 1, 60, false],
	embers: [`${FX}/embers.webp`, 1, 1, 1, 60, true],
	explosion: [`${FX}/explosion-8x8.webp`, 8, 8, 60, 24, false],
	smoke: [`${FX}/smoke-8x1.webp`, 8, 1, 1, 90, false],
	splash: [`${FARM_FX}/splash.webp`, 1, 1, 1, 40, false],
} as const;

/** The pictures of the smoke sheet that have smoke in them. */
const SMOKES = 5;

/** A robot's pieces lie on the ground this long, then sink away. */
const GIB_LIFE = 1.9;
const SCRAP_LIFE = 1.1;

/** What a scene of explosions is built with. */
export interface FxOptions {
	/** Fewer pieces and puffs: for a phone and for reduced motion. */
	calm: boolean;
	shadows: boolean;
}

export type DefenceFx = ReturnType<typeof createDefenceFx>;

const between = (least: number, most: number) =>
	least + Math.random() * (most - least);

export function createDefenceFx(
	kit: StageKit,
	parent: Three.Object3D,
	stock: ShapeStock,
	options: FxOptions
) {
	const { THREE } = kit;
	const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
	const pictures = new THREE.TextureLoader();
	const sheet = (key: keyof typeof SHEETS): Sprites => {
		const [url, columns, rows, plays, most, glows] = SHEETS[key];
		const texture = pictures.load(url);
		texture.colorSpace = THREE.SRGBColorSpace;
		return createSprites(
			THREE,
			parent,
			{ columns, glows, plays, rows, texture },
			most
		);
	};
	const sprites = {
		drip: sheet("drip"),
		dust: sheet("dust"),
		embers: sheet("embers"),
		explosion: sheet("explosion"),
		glow: createSprites(
			THREE,
			parent,
			{ columns: 1, glows: true, plays: 1, rows: 1, texture: softGlow(THREE) },
			120
		),
		smoke: sheet("smoke"),
		splash: sheet("splash"),
	};
	const some = (count: number) =>
		options.calm ? Math.max(1, Math.round(count * 0.5)) : count;

	const tracers = createTracers(THREE, parent);
	const flyers = createFlyers(kit, parent, stock, {
		shadows: options.shadows,
		smoke: (at) => smokeAt(at, 0.16, 0.42, 0.5),
	});
	const { launch, warm } = flyers;

	/* -------------------------------- parts ------------------------------- */

	const FIRE = new THREE.Color(0xff_b0_54);
	const SPARK = new THREE.Color(0xff_d9_80);
	const ZAP = new THREE.Color(0x7c_c8_ff);
	const JARATE = new THREE.Color(0xf4_d8_3a);
	const EARTH = new THREE.Color(0xff_ff_ff);

	function smokeAt(at: Point, from: number, to: number, alpha: number) {
		sprites.smoke.add({
			alpha,
			at,
			drift: vec(between(-0.1, 0.1), between(0.25, 0.5), 0),
			frame: Math.floor(Math.random() * SMOKES),
			from,
			life: between(0.7, 1.1),
			roll: between(-1, 1),
			to,
		});
	}

	function flash(at: Point, size: number, colour = FIRE, life = 0.09) {
		sprites.glow.add({ at, from: size, life, tint: colour, to: size * 0.7 });
		sprites.glow.add({ at, from: size * 0.4, life, to: size * 0.2 });
	}

	function sparks(at: Point, count: number, colour = SPARK, power = 1.6) {
		for (let i = 0; i < some(count); i += 1) {
			sprites.glow.add({
				at,
				drift: vec(
					between(-power, power),
					between(0.3, power * 1.3),
					between(-power, power) * 0.6
				),
				drop: 6,
				from: between(0.05, 0.1),
				life: between(0.2, 0.42),
				tint: colour,
				to: 0.02,
			});
		}
	}

	function tracer(
		from: Point,
		to: Point,
		colour = SPARK,
		thick = 0.035,
		delay = 0
	) {
		tracers.add(from, to, colour, thick, delay);
	}

	function dust(at: Point, size: number) {
		sprites.dust.add({
			alpha: 0.75,
			at: vec(at.x, at.y + size * 0.25, at.z),
			drift: vec(0, 0.25, 0),
			from: size * 0.5,
			life: 0.7,
			roll: between(-1, 1),
			tint: EARTH,
			to: size * 1.3,
		});
	}

	/** An explosion `size` metres across. */
	function boom(at: Point, size: number) {
		flash(at, size * 1.6, FIRE, 0.14);
		sprites.explosion.add({
			at: vec(at.x, at.y + size * 0.24, at.z),
			from: size * 1.2,
			life: 0.72,
			roll: between(-0.4, 0.4),
			to: size * 1.5,
		});
		sprites.embers.add({
			at: vec(at.x, at.y + size * 0.2, at.z),
			drift: vec(0, 0.9, 0),
			from: size * 0.5,
			life: 0.6,
			roll: between(-2, 2),
			to: size * 1.4,
		});
		for (let i = 0; i < some(4); i += 1) {
			sprites.smoke.add({
				alpha: 0.55,
				at: vec(
					at.x + between(-0.25, 0.25) * size,
					at.y + between(0.1, 0.4) * size,
					at.z + 0.02
				),
				delay: 0.22,
				drift: vec(between(-0.25, 0.25), between(0.4, 0.8), 0),
				frame: i % SMOKES,
				from: size * 0.4,
				life: between(0.8, 1.3),
				roll: between(-1, 1),
				to: size * 0.95,
			});
		}
		dust(at, size);
	}

	/** Throws these models apart from `at`. */
	function breakUp(
		models: readonly string[],
		at: Point,
		scale: number,
		height: number
	) {
		const list = options.calm ? models.slice(0, 4) : models;
		for (const [index, model] of list.entries()) {
			if (!flyers.has(model)) {
				// Not here yet: the next one of its kind breaks apart.
				warm(model).catch(() => undefined);
				continue;
			}
			const high = (1 - (index + 0.5) / list.length) * height;
			launch(model, vec(at.x, at.y + high, at.z), {
				life: GIB_LIFE * between(0.85, 1.1),
				scale,
				speed: vec(between(-1.5, 1.9), between(1.6, 3.6), between(-1.2, 1.2)),
				spin: vec(between(-9, 9), between(-9, 9), between(-9, 9)),
				turn: new THREE.Euler(0, -Math.PI / 2, 0),
			});
		}
	}

	return {
		boom,
		/** A robot falls apart: a burst, its pieces and the scrap it carried. */
		breakRobot(
			models: readonly string[],
			where: Point,
			scale: number,
			height: number
		) {
			// The caller moves its point on while the scrap still flies.
			const at = where.clone();
			const middle = vec(at.x, at.y + height * 0.5, at.z);
			boom(middle, height * 0.95);
			sparks(middle, 9);
			breakUp(models, at, scale, height);
			for (let i = 0; i < (height > 1.5 ? 3 : 1); i += 1) {
				launch(FLYING.scrap, vec(at.x, at.y + height * 0.6, at.z), {
					life: SCRAP_LIFE,
					path: (k, spot) => {
						spot.set(
							at.x + (i - 1) * 0.35 * k,
							at.y + height * 0.6 + Math.sin(k * 2.4) * 1.15,
							at.z + 0.2 * k
						);
					},
					scale: 1.5,
					spin: vec(0, 7, 0),
				});
			}
		},
		/** A Payload Pumpkin is gone, and what stood round it with it. */
		burst(at: Point, reach: number) {
			boom(vec(at.x, at.y + 0.3, at.z), reach * 1.25);
			breakUp(PUMPKIN_PIECES, at, 0.5, 0.7);
		},
		dispose() {
			for (const one of Object.values(sprites)) {
				one.dispose();
			}
			flyers.dispose();
			tracers.dispose();
		},
		dust,
		/** Fire that rises from `at`, for a burning barn. */
		fire(at: Point, size: number) {
			sprites.glow.add({
				alpha: 0.8,
				at,
				drift: vec(between(-0.1, 0.1), between(0.5, 0.9), 0),
				from: size,
				life: between(0.35, 0.6),
				tint: FIRE,
				to: size * 0.2,
			});
			if (Math.random() < 0.3) {
				sprites.embers.add({
					alpha: 0.8,
					at,
					drift: vec(between(-0.2, 0.2), 1, 0),
					from: size * 0.6,
					life: 0.8,
					roll: between(-2, 2),
					to: size,
				});
			}
		},
		/** A flamethrower's stream. */
		flames(from: Point, to: Point) {
			for (let i = 0; i < some(6); i += 1) {
				const at = from.clone().lerp(to, i / 6);
				sprites.glow.add({
					alpha: 0.9,
					at,
					delay: i * 0.02,
					drift: vec(-0.6, 0.35, between(-0.15, 0.15)),
					from: 0.14 + i * 0.05,
					life: 0.26,
					tint: FIRE,
					to: 0.32 + i * 0.05,
				});
			}
		},
		flash,
		/** Throws a model in a bow from `from` to `to`. */
		lob(
			model: keyof typeof FLYING,
			from: Point,
			to: Point,
			seconds: number,
			done: () => void
		) {
			const start = from.clone();
			const end = to.clone();
			const bow = 0.5 + start.distanceTo(end) * 0.16;
			launch(FLYING[model], start, {
				done,
				life: seconds,
				path: (k, at) => {
					at.copy(start).lerp(end, k);
					at.y += Math.sin(k * Math.PI) * bow;
				},
				scale: model === "bomb" ? 1.2 : 1.25,
				spin: vec(0, 0, -11),
			});
		},
		/** A rocket from `from` to `to`; `done` when it is there. */
		rocket(from: Point, to: Point, seconds: number, done: () => void) {
			const start = from.clone();
			const end = to.clone();
			const way = end.clone().sub(start).normalize();
			launch(FLYING.rocket, start, {
				done,
				heading: new THREE.Quaternion().setFromUnitVectors(vec(0, 1, 0), way),
				life: seconds,
				path: (k, at) => {
					at.copy(start).lerp(end, k);
				},
				scale: 0.85,
				smokes: true,
			});
		},
		setShade(shade: Three.Color) {
			for (const one of Object.values(sprites)) {
				one.setShade(shade);
			}
		},
		smoke: smokeAt,
		/** Jarate, over everything near `at`. */
		soak(at: Point) {
			sprites.splash.add({
				at: vec(at.x, at.y + 0.35, at.z),
				from: 0.4,
				life: 0.5,
				roll: between(-1, 1),
				tint: JARATE,
				to: 1.9,
			});
			for (let i = 0; i < some(10); i += 1) {
				sprites.drip.add({
					at,
					drift: vec(between(-1.7, 1.7), between(1, 2.6), between(-1.1, 1.1)),
					drop: 7,
					from: 0.14,
					life: between(0.45, 0.7),
					tint: JARATE,
					to: 0.09,
				});
			}
		},
		sparks,
		/** Moves everything on by `dt` seconds. */
		step(dt: number) {
			flyers.step(dt);
			tracers.step(dt);
			for (const one of Object.values(sprites)) {
				one.step(dt);
			}
		},
		tracer,
		warm,
		/** Electricity: a flicker at `at`, and an arc to `to` when it has one. */
		zap(at: Point, to?: Point) {
			flash(at, 0.55, ZAP, 0.12);
			sparks(at, 3, ZAP, 1.1);
			if (!to) {
				return;
			}
			let from = at;
			for (let i = 1; i <= 4; i += 1) {
				const next = at.clone().lerp(to, i / 4);
				if (i < 4) {
					next.y += between(-0.14, 0.2);
					next.z += between(-0.14, 0.14);
				}
				tracer(from, next, ZAP, 0.03);
				from = next;
			}
		},
	};
}
