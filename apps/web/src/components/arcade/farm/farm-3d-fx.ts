/**
 * Titan Farm in 3D: the moments' motion (a pop, a drink, a ripe bounce, the
 * wet soil, the bucket's pour), the soft shadow under the bed and the
 * lights. Plain numbers and three.js objects, drawn by farm-3d-world.ts.
 */

import { LIGHTS } from "@hype/tf-stage";
import type * as Three from "three";

/** Seconds since a moment started, or null. */
export interface Moments {
	drink: number | null;
	pop: number | null;
	pour: number | null;
	wet: number | null;
}

/** The moments' ends: a pop 0.6 s, a drink 1.5 s, the soil dries in 4 s,
 * the bucket pours 1.7 s. */
const MOMENT_ENDS: Record<keyof Moments, number> = {
	drink: 1.5,
	pop: 0.6,
	pour: 1.7,
	wet: 4,
};

const ease = (t: number) => t * t * (3 - 2 * t);
export const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

/** Moves each running moment on by `dt` seconds and ends the finished ones. */
export function stepMoments(moments: Moments, dt: number) {
	for (const key of Object.keys(moments) as (keyof Moments)[]) {
		const at = moments[key];
		if (at === null) {
			continue;
		}
		moments[key] = at + dt > MOMENT_ENDS[key] ? null : at + dt;
	}
}

/** A pop's scale over its 0.6 s: out of the earth, past full, settled. */
function popScale(t: number): [number, number] {
	if (t >= 1) {
		return [1, 1];
	}
	if (t < 0.65) {
		const k = ease(t / 0.65);
		return [0.4 + 0.68 * k, 0.3 + 0.82 * k];
	}
	const k = ease((t - 0.65) / 0.35);
	return [1.08 - 0.08 * k, 1.12 - 0.12 * k];
}

/** A round soft shadow, drawn once. */
export function softShadow(THREE: typeof Three): Three.Texture {
	const canvas = document.createElement("canvas");
	canvas.width = 128;
	canvas.height = 128;
	const paint = canvas.getContext("2d");
	if (paint) {
		const fall = paint.createRadialGradient(64, 64, 8, 64, 64, 64);
		fall.addColorStop(0, "rgb(20 12 6 / 0.62)");
		fall.addColorStop(0.55, "rgb(20 12 6 / 0.32)");
		fall.addColorStop(1, "rgb(20 12 6 / 0)");
		paint.fillStyle = fall;
		paint.fillRect(0, 0, 128, 128);
	}
	const texture = new THREE.CanvasTexture(canvas);
	texture.colorSpace = THREE.SRGBColorSpace;
	return texture;
}

/** How the crop stands this frame: its width and height scale and its lift. */
export function cropPose(
	moments: Moments,
	ready: boolean,
	t: number
): { lift: number; sx: number; sy: number } {
	let [sx, sy] = moments.pop === null ? [1, 1] : popScale(moments.pop / 0.6);
	let lift = 0;
	const drink =
		moments.drink === null ? 0 : clamp01((moments.drink - 0.6) / 0.9);
	if (drink > 0) {
		const squash = Math.sin(drink * Math.PI) * 0.06;
		sx *= 1 + squash;
		sy *= 1 - squash;
	}
	const beat = (t % 1.5) / 1.5;
	if (ready && beat < 0.45) {
		const hop = Math.sin((beat / 0.45) * Math.PI);
		lift = hop * 0.05;
		sy *= 1 + hop * 0.04;
	}
	return { lift, sx, sy };
}

/** How wet the soil looks `t` seconds after a watering: soaks, then dries. */
export function wetness(t: number): number {
	if (t < 0.5) {
		return t / 0.5;
	}
	return 1 - clamp01((t - 0.5) / 3.5);
}

/** The bucket `k` of the way through its pour: how far in, how far tipped. */
export function pourPose(k: number): { inOut: number; tip: number } {
	let inOut = 1;
	if (k < 0.2) {
		inOut = ease(k / 0.2);
	} else if (k > 0.82) {
		inOut = 1 - ease(clamp01((k - 0.82) / 0.18));
	}
	let tip = 0;
	if (k >= 0.25 && k < 0.45) {
		tip = ease((k - 0.25) / 0.2);
	} else if (k >= 0.45 && k < 0.75) {
		tip = 1;
	} else if (k >= 0.75) {
		tip = 1 - ease(clamp01((k - 0.75) / 0.15));
	}
	return { inOut, tip };
}

/** How the farm is lit in one theme, over the map's own baked light. */
export interface FarmLook {
	/** How bright the sky behind the yard is drawn, 1 as the map has it. */
	air: number;
	/** The camera's exposure: it opens the whole yard up. */
	exposure: number;
	/** The light from the camera's side, so the crop's face reads. */
	fill: number;
	lantern: number;
	/** The cool light from behind that cuts the crop out of the yard. */
	rim: number;
	sky: number;
	sun: number;
	/** How much of the sky's tint is washed out, 0 (the map's own) to 1
	 * (white), so green leaves stay green in Harvest's yellow air. */
	wash: number;
}

export const FARM_LOOKS: Readonly<Record<"day" | "night", FarmLook>> = {
	day: {
		air: 0.6,
		exposure: 2.6,
		fill: 1.1,
		lantern: 0,
		rim: 0.6,
		sky: 1.3,
		sun: 2.4,
		wash: 0.6,
	},
	night: {
		air: 1.3,
		exposure: 2.8,
		fill: 0.5,
		lantern: 2.4,
		rim: 0.5,
		sky: 0.9,
		sun: 0.8,
		wash: 0.35,
	},
};

export interface FarmLights {
	/** The light from the camera's side. */
	fill: Three.DirectionalLight;
	hemi: Three.HemisphereLight;
	/** The night's lamp by the bed, off by day. */
	lantern: Three.PointLight;
	/** The light from behind the bed. */
	rim: Three.DirectionalLight;
	sun: Three.DirectionalLight;
}

/** The light: the map's sky colour all round, its sun from its own way as
 * the key, and the site's studio rig for the rest, a cool fill from where the
 * camera stands and a cool rim from behind. Only the sun casts a shadow, in a
 * map `shadowSize` pixels square. */
export function farmLights(
	THREE: typeof Three,
	shadowSize: number
): FarmLights {
	const hemi = new THREE.HemisphereLight(0xff_ff_ff, 0x8a_70_56);
	const fill = new THREE.DirectionalLight(LIGHTS.studio.fill[0]);
	const rim = new THREE.DirectionalLight(LIGHTS.studio.rimCool[0]);
	const sun = new THREE.DirectionalLight(0xff_ff_ff);
	sun.castShadow = true;
	sun.shadow.mapSize.set(shadowSize, shadowSize);
	sun.shadow.bias = -0.0005;
	sun.shadow.normalBias = 0.02;
	const box = sun.shadow.camera;
	box.left = -4;
	box.right = 4;
	box.top = 4;
	box.bottom = -4;
	box.near = 0.5;
	box.far = 40;
	const lantern = new THREE.PointLight(0xff_b8_6a, 0, 6, 1.6);
	return { fill, hemi, lantern, rim, sun };
}
