/**
 * Titan Farm in 3D, drawn with three.js: the farm stands in Harvest itself
 * (TF2's farm map, the Harvest Event's by night) with the map's own baked
 * light and sky, and the crate beds, the crops and the yard props are TF2's
 * own models (farm-3d-spec.ts). The camera is fitted so the picked bed lands
 * on the page's plot box, so the HTML moments over the plot (rain, seeds, the
 * harvest flying to the wallet) and the stake sign stay where they were.
 *
 * The models are farm-3d-models.ts, a bed and its crop farm-3d-crop.ts, the
 * row of beds farm-3d-row.ts, the buildings farm-3d-buildings.ts, the moments'
 * motion and the lights farm-3d-fx.ts.
 *
 * No React here: farm-3d.tsx owns the canvas and calls this.
 */

import {
	createMapSet,
	DEFAULT_ASSET_BASE,
	fetchMaps,
	loadStageKit,
	type MapSet,
	type StageKit,
} from "@hype/tf-stage";
import { createFarmBuildings } from "./farm-3d-buildings";
import { type FarmFrame, fitDistance } from "./farm-3d-frame";
import {
	FARM_LOOKS,
	type FarmLook,
	farmLights,
	type Moments,
	pourPose,
	stepMoments,
} from "./farm-3d-fx";
import { createFarmModels } from "./farm-3d-models";
import { createFarmRow, type FarmRowBed } from "./farm-3d-row";
import {
	FARM_BED,
	FARM_BED_AT,
	FARM_BUCKET,
	FARM_MAPS,
	FARM_YARD,
	rowSlots,
} from "./farm-3d-spec";

export type FarmTheme = "day" | "night";

/** Where the picked bed stands and how the camera looks at it, in the map's stage
 * space (the spot of FARM_MAPS is the origin, metres). */
export interface FarmView {
	/** The bed's middle on the ground, x and z. */
	bed: readonly [number, number];
	/** Field of view, degrees (vertical). */
	fov: number;
	/** The way the camera looks, degrees about the upright (0 looks along +z). */
	heading: number;
	/** How far the camera looks down, degrees. */
	pitch: number;
	/** Where in the plot box, from its top (0 to 1), the bed's middle lands. */
	plotY: number;
}

export const FARM_VIEW: FarmView = {
	bed: FARM_BED_AT,
	fov: 46,
	heading: 0,
	pitch: 11,
	plotY: 0.42,
};

export type { FarmFrame } from "./farm-3d-frame";

export interface FarmWorld {
	dispose: () => void;
	/** Fits the bed into `box` on a canvas of `width` by `height` CSS px. */
	frame: (box: FarmFrame, width: number, height: number) => void;
	/** Plays a one-shot moment. */
	play: (moment: "drink" | "pop" | "pour" | "wet") => void;
	/** Draws or holds still (an off-screen farm draws nothing). */
	run: (on: boolean) => void;
	/** Shows these beds with bed `picked` in the middle; resolves when they show. */
	setBeds: (beds: readonly FarmRowBed[], picked: number) => Promise<void>;
	/** Shows the farm's buildings, by id; resolves when they stand. */
	setBuildings: (ids: readonly string[]) => Promise<void>;
	setTheme: (theme: FarmTheme) => Promise<void>;
}

const DEG = Math.PI / 180;
/** Least milliseconds between two frames: half a 60 Hz screen's while the
 * crop only sways, rarely when nothing moves; a moment plays at full rate. */
const CALM_MS = 30;
const STILL_MS = 240;
/** A phone's screen is small and its pixels many: fewer are drawn there. */
const PHONE_WIDTH = 640;
const SHARP = { desk: 1.75, phone: 1.5 } as const;
/** The sun's shadow map, in pixels square: a quarter of the work on a phone. */
const SHADOW = { desk: 1024, phone: 512 } as const;
/** Milliseconds of the map's light baked at a stretch: nothing 3D shows
 * before it is done, so it runs in longer slices than the stage's own. */
const BAKE_MS = 20;

export async function createFarmWorld(
	canvas: HTMLCanvasElement,
	options: {
		base?: string;
		looks?: Readonly<Record<FarmTheme, FarmLook>>;
		reducedMotion: boolean;
		soil: string;
		theme: FarmTheme;
		view?: FarmView;
	}
): Promise<FarmWorld> {
	const kit: StageKit = await loadStageKit();
	const { THREE } = kit;
	const base = options.base ?? DEFAULT_ASSET_BASE;
	const view = options.view ?? FARM_VIEW;
	const looks = options.looks ?? FARM_LOOKS;

	const renderer = new THREE.WebGLRenderer({
		antialias: true,
		canvas,
		powerPreference: "low-power",
	});
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	renderer.toneMapping = THREE.NeutralToneMapping;
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = THREE.PCFShadowMap;
	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera(view.fov, 1, 0.05, 600);

	const models = createFarmModels(kit, base);
	const maps = await fetchMaps(base);
	const mapSet: MapSet = createMapSet(kit, scene, models.load, base);

	const { fill, hemi, lantern, rim, sun } = farmLights(
		THREE,
		window.innerWidth < PHONE_WIDTH ? SHADOW.phone : SHADOW.desk
	);
	scene.add(hemi, sun, sun.target, fill, fill.target, rim, rim.target);

	// The farm's place: on the map's floor under the picked bed's middle.
	const farm = new THREE.Group();
	farm.name = "farm";
	scene.add(farm);
	// Looked for from just over the floor the spot stands on, so a roof or a
	// tree over the yard is never taken for the ground.
	const ray = new THREE.Raycaster();
	function groundAt(x: number, z: number, near: number): number {
		ray.set(new THREE.Vector3(x, near + 1, z), new THREE.Vector3(0, -1, 0));
		ray.far = 3;
		return mapSet.ground(ray)?.[1] ?? near;
	}

	const row = await createFarmRow(kit, models, { farm, soil: options.soil });
	const { soilY } = row;

	// The yard props, each on the map's floor.
	const yard = new THREE.Group();
	farm.add(yard);
	lantern.position.set(-FARM_BED.width * 0.55, 1.1, 0.4);
	farm.add(lantern);

	// The watering bucket, hidden until a pour.
	const bucket = new THREE.Group();
	bucket.visible = false;
	farm.add(bucket);

	const moments: Moments = { drink: null, pop: null, pour: null, wet: null };
	let running = false;
	let distance = 6;
	/** The bed in the middle, from 1. */
	let shown = 0;
	/** The canvas's size and sharpness as last set. */
	let sized = "";
	// Seconds the farm has been drawn, and when the last frame was.
	let elapsed = 0;
	let last = performance.now();
	const tick = () => {
		const now = performance.now();
		const dt = Math.min(0.1, (now - last) / 1000);
		last = now;
		elapsed += dt;
		return dt;
	};
	let groundY = 0;
	/** The ground's height at a place in bed space, from the farm's own foot. */
	const groundOf = (x: number, z: number) => {
		const spot = farm.localToWorld(new THREE.Vector3(x, 0, z));
		return groundAt(spot.x, spot.z, groundY) - groundY;
	};
	const buildings = createFarmBuildings(kit, models, { farm, groundOf });

	function place() {
		const [x, z] = view.bed;
		groundY = groundAt(x, z, 0);
		farm.position.set(x, groundY, z);
		// The bed faces the camera.
		farm.rotation.y = view.heading * DEG + Math.PI;
		farm.updateMatrixWorld(true);
		row.settle(rowSlots().map((side) => groundOf(side, 0)));
		for (const child of yard.children) {
			const at = child.userData.at as [number, number, number];
			child.position.set(at[0], groundOf(at[0], at[2]), at[2]);
		}
		buildings.settle();
	}

	function light(look: FarmLook) {
		renderer.toneMappingExposure = look.exposure;
		scene.backgroundIntensity = look.air;
		hemi.intensity = look.sky;
		sun.intensity = look.sun;
		fill.intensity = look.fill;
		lantern.intensity = look.lantern;
		rim.intensity = look.rim;
		// The fill stands over the camera's shoulder.
		fill.target.position.copy(farm.position);
		fill.position.copy(farm.localToWorld(new THREE.Vector3(2, 3, 5)));
		// The rim from behind the bed, on the other side.
		rim.target.position.copy(farm.position);
		rim.position.copy(farm.localToWorld(new THREE.Vector3(-3, 3, -4)));
		const here = mapSet.lightAt([farm.position.x, groundY, farm.position.z]);
		if (!here) {
			return;
		}
		hemi.color.set(here.ambient).lerp(new THREE.Color(0xff_ff_ff), look.wash);
		const way = new THREE.Vector3(...here.sun.direction).normalize();
		sun.color.set(here.sun.color);
		sun.target.position.copy(farm.position);
		sun.position.copy(farm.position).addScaledVector(way, -20);
		const { sky } = mapSet;
		scene.background = sky ? sky.texture : new THREE.Color(0x4f_93_ad);
		if (sky) {
			scene.backgroundRotation.set(0, sky.yaw, 0);
		}
	}

	async function setTheme(theme: FarmTheme) {
		const problem = await mapSet.show(FARM_MAPS[theme], maps, undefined, {
			bakeMs: BAKE_MS,
		});
		if (problem) {
			throw new Error(problem);
		}
		place();
		light(looks[theme]);
	}

	function frame(plot: FarmFrame, width: number, height: number) {
		const size = { height: Math.max(1, height), width: Math.max(1, width) };
		// Far enough that the bed's width fills the box's width; a box that
		// is not laid out keeps the last fit (#895).
		const away = fitDistance(FARM_BED.width, view.fov, size.height, plot.width);
		if (away === null) {
			return;
		}
		distance = away;
		const sharp = size.width < PHONE_WIDTH ? SHARP.phone : SHARP.desk;
		const ratio = Math.min(window.devicePixelRatio, sharp);
		const next = `${size.width}x${size.height}@${ratio}`;
		// Setting the size empties the canvas, so only when it is another one.
		if (next !== sized) {
			sized = next;
			renderer.setPixelRatio(ratio);
			renderer.setSize(size.width, size.height, false);
		}
		camera.aspect = size.width / size.height;
		const cx = plot.x + plot.width / 2;
		const cy = plot.y + plot.height * view.plotY;
		camera.setViewOffset(
			size.width,
			size.height,
			size.width / 2 - cx,
			size.height / 2 - cy,
			size.width,
			size.height
		);
		camera.updateProjectionMatrix();
		// At once: the loop may wait a while, and the farm would blink out.
		draw(0);
	}

	function aim(t: number) {
		const drift = options.reducedMotion ? 0 : Math.sin(t / 9) * 1.4;
		const heading = (view.heading + drift) * DEG;
		const pitch = view.pitch * DEG;
		const look = new THREE.Vector3(
			Math.sin(heading) * Math.cos(pitch),
			-Math.sin(pitch),
			Math.cos(heading) * Math.cos(pitch)
		);
		const centre = new THREE.Vector3(0, row.height * 0.5, 0).applyMatrix4(
			farm.matrixWorld
		);
		camera.position.copy(centre).addScaledVector(look, -distance);
		camera.lookAt(centre);
	}

	function animate(t: number, dt: number) {
		stepMoments(moments, dt);
		row.animate({ dt, moments, still: options.reducedMotion, t });
		if (!options.reducedMotion) {
			buildings.animate(t);
		}

		// The bucket swings in over the crop, tips, and goes.
		bucket.visible = moments.pour !== null;
		if (moments.pour !== null) {
			const { inOut, tip } = pourPose(moments.pour / 1.7);
			bucket.scale.setScalar(Math.max(0.001, inOut));
			bucket.position.set(0.42 + (1 - inOut) * 0.3, soilY + 0.95, 0.12);
			bucket.rotation.set(0, 0, tip * 105 * DEG);
		}
	}

	function draw(dt: number) {
		const t = elapsed;
		animate(t, dt);
		aim(t);
		renderer.render(scene, camera);
	}

	function loop() {
		const playing =
			row.rolling() || Object.values(moments).some((at) => at !== null);
		const calm = options.reducedMotion ? STILL_MS : CALM_MS;
		if (playing || performance.now() - last >= calm) {
			draw(tick());
		}
	}

	await setTheme(options.theme);

	// The yard and the bucket, placed once the map is there.
	const yardParts = await Promise.all(
		FARM_YARD.map((spec) => models.piece(spec))
	);
	for (const [index, part] of yardParts.entries()) {
		part.userData.at = FARM_YARD[index]?.at;
		yard.add(part);
	}
	place();
	const bucketPart = await models.piece({
		at: [0, 0, 0],
		height: 0.42,
		model: FARM_BUCKET,
	});
	bucketPart.position.y = -0.21;
	bucket.add(bucketPart);

	return {
		dispose() {
			renderer.setAnimationLoop(null);
			mapSet.dispose();
			models.dispose();
			row.dispose();
			buildings.dispose();
			renderer.dispose();
			if (!canvas.isConnected) {
				renderer.forceContextLoss();
			}
		},
		frame,
		play(moment) {
			moments[moment] = 0;
			if (!running) {
				draw(0);
			}
		},
		run(on) {
			if (on === running) {
				return;
			}
			running = on;
			if (on) {
				last = performance.now();
				renderer.setAnimationLoop(loop);
			} else {
				renderer.setAnimationLoop(null);
			}
		},
		setBeds: async (beds, picked) => {
			if (picked !== shown) {
				// What was playing belongs to the bed that leaves the middle.
				shown = picked;
				Object.assign(moments, {
					drink: null,
					pop: null,
					pour: null,
					wet: null,
				});
			}
			await row.set(beds, picked);
			if (!running) {
				draw(0);
			}
		},
		setBuildings: async (ids) => {
			await buildings.set(ids);
			if (!running) {
				draw(0);
			}
		},
		setTheme: async (theme) => {
			await setTheme(theme);
			if (!running) {
				draw(0);
			}
		},
	};
}
