/**
 * Farm defence in 3D, drawn with three.js: the lanes lie in Harvest itself
 * (TF2's farm map, the Harvest Event's by night), the crops and the barn are
 * TF2's models and the robots its Mann vs. Machine ones. It draws the picture
 * of the fight the page has anyway (defence-loop.ts) and decides nothing: the
 * rules, the clock and the server's replay know nothing of it.
 *
 * The ground and the barn are defence-3d-land.ts, the crops
 * defence-3d-crops.ts, the robots defence-3d-robots.ts, what flies and bursts
 * defence-3d-fx.ts, the health bars defence-3d-marks.ts.
 *
 * No React here: use-defence-3d.ts owns the canvas and calls this.
 */
import {
	createMapSet,
	createWarmUp,
	DEFAULT_ASSET_BASE,
	fetchMaps,
	loadStageKit,
} from "@hype/tf-stage";
import {
	FARM_LOOKS,
	type FarmLook,
	farmLights,
	softShadow,
} from "../farm-3d-fx";
import { createFarmModels } from "../farm-3d-models";
import { FARM_MAPS } from "../farm-3d-spec";
import type { FarmTheme } from "../farm-3d-world";
import { createDefenceCrops } from "./defence-3d-crops";
import { createDefenceFx } from "./defence-3d-fx";
import { createDefenceLand } from "./defence-3d-land";
import { makeRoom } from "./defence-3d-map";
import { createDefenceMarks } from "./defence-3d-marks";
import { type CropPictures, takeCropPictures } from "./defence-3d-pictures";
import { createDefenceRobots, ROBOTS_BY_WAVE } from "./defence-3d-robots";
import { createCrowd, createShapeStock } from "./defence-3d-shapes";
import {
	DEFENCE_PLACE,
	FLYING,
	PUMPKIN_PIECES,
	ROBOT_LOOKS,
} from "./defence-3d-spec";
import {
	FIELD,
	fitCamera,
	groundTransform,
	metrePixels,
	SHOTS,
	type Vec,
} from "./defence-3d-view";
import { changesBetween, isNewRun } from "./defence-changes";
import type { DefenceView } from "./defence-loop";

export interface DefenceWorld {
	dispose: () => void;
	/** Fits the field into a canvas of this size (CSS px), and answers the CSS
	 * transform that lays the page's tiles on it. */
	frame: (width: number, height: number) => string;
	/** The belt's pictures of the crops, as object URLs of this world. */
	pictures: CropPictures;
	/** Draws or holds still (a field out of sight draws nothing). */
	run: (on: boolean) => void;
	/** Shows this picture of the fight, and what happened on the way to it. */
	set: (view: DefenceView) => void;
	setTheme: (theme: FarmTheme) => Promise<void>;
}

/** Least milliseconds between two frames. */
const PACE = { desk: 12, phone: 30 } as const;
const SHARP = { desk: 1.75, phone: 1.5 } as const;
const SHADOW = 2048;
/** The sun's shadow reaches this far from the middle of the field, metres. */
const SHADOW_REACH = 9;
/** Milliseconds of the map's light baked at a stretch. */
const BAKE_MS = 20;
/** A canvas wider than this for its height shows the wide shot. */
const WIDE = 1.6;
/** Frames measured before the picture is made lighter, and the pace (ms a
 * frame) that is too slow. */
const MEASURED = 45;
const SLOW_MS = 42;
/** One long wait (something loads) counts as this much: it is not the pace. */
const HITCH_MS = 150;
/** Kinds of the first waves: the field waits for these and for no other. */
const FIRST_KINDS = 2;
/** The robots, soil and shots are lit a little more than the farm's one bed,
 * which stands right in front of the camera. */
const LOOKS: Readonly<Record<FarmTheme, FarmLook>> = {
	day: { ...FARM_LOOKS.day, fill: 1.3, rim: 0.8 },
	night: {
		...FARM_LOOKS.night,
		fill: 1,
		lantern: 0,
		rim: 1,
		sky: 1.5,
		sun: 1.4,
	},
};
/** How bright smoke and dust are in each theme. */
const AIR = { day: 0xff_ff_ff, night: 0x9a_98_b8 } as const;
/** The space the whole scene takes up, for the camera's near end. */
const SCENE_CORNERS: readonly Vec[] = [-4.8, 12.4].flatMap((x) =>
	[0, 3.3].flatMap((y) => [-0.6, 8.6].map((z): Vec => [x, y, z]))
);

export async function createDefenceWorld(
	canvas: HTMLCanvasElement,
	options: {
		base?: string;
		phone: boolean;
		reducedMotion: boolean;
		theme: FarmTheme;
	}
): Promise<DefenceWorld> {
	const kit = await loadStageKit();
	const { THREE } = kit;
	const base = options.base ?? DEFAULT_ASSET_BASE;
	const { phone, reducedMotion: still } = options;

	const renderer = new THREE.WebGLRenderer({
		// Clear behind the crops of the belt's pictures.
		alpha: true,
		antialias: true,
		canvas,
		powerPreference: phone ? "low-power" : "default",
	});
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	renderer.toneMapping = THREE.NeutralToneMapping;
	renderer.shadowMap.enabled = !phone;
	renderer.shadowMap.type = THREE.PCFShadowMap;
	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera(30, 1, 1, 700);
	const models = createFarmModels(kit, base);
	const stock = createShapeStock(kit, models);
	const mapSet = createMapSet(kit, scene, models.load, base);
	const lights = farmLights(THREE, SHADOW);
	const { fill, hemi, rim, sun } = lights;
	scene.add(hemi, sun, sun.target, fill, fill.target, rim, rim.target);
	Object.assign(sun.shadow.camera, {
		bottom: -SHADOW_REACH,
		far: 60,
		left: -SHADOW_REACH,
		right: SHADOW_REACH,
		top: SHADOW_REACH,
	});
	const field = new THREE.Group();
	field.name = "farm-defence";
	scene.add(field);

	const toWorld = ([x, y, z]: Vec) =>
		field.localToWorld(new THREE.Vector3(x, y, z));
	const middle: Vec = [FIELD.wide / 2, 0, FIELD.deep / 2];

	const fx = createDefenceFx(kit, field, stock, {
		calm: phone || still,
		shadows: !phone,
	});
	const marks = createDefenceMarks(THREE, field);
	const robots = createDefenceRobots(kit, base, models, field, fx, {
		phone,
		shadows: !phone,
	});

	/** The soft shadow every robot has under it, also without the sun's. */
	const blobParts = {
		geometry: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
		material: new THREE.MeshBasicMaterial({
			depthWrite: false,
			map: softShadow(THREE),
			toneMapped: false,
			transparent: true,
		}),
	};
	const blobs = createCrowd(THREE, field, [blobParts], 80, false);
	const blobAt = new THREE.Matrix4();

	const warmUp = createWarmUp(THREE, renderer, scene, camera);
	let running = false;
	let last: DefenceView | null = null;
	let before = performance.now();
	let elapsed = 0;
	/** How hard the camera shakes, 0 to 1. */
	let shaking = 0;
	const home = { at: new THREE.Vector3(), look: new THREE.Vector3() };
	const size = { height: 1, width: 1 };
	/** CSS px of a metre in the middle of the field. */
	let pixels = 100;
	let sharp = 0;
	const pace = { frames: 0, spent: 0 };

	function dispose() {
		renderer.setAnimationLoop(null);
		warmUp.dispose();
		for (const url of Object.values(pictures)) {
			URL.revokeObjectURL(url);
		}
		land?.dispose();
		crops?.dispose();
		robots.dispose();
		fx.dispose();
		marks.dispose();
		blobs.dispose();
		blobParts.geometry.dispose();
		blobParts.material.map?.dispose();
		blobParts.material.dispose();
		mapSet.dispose();
		stock.dispose();
		models.dispose();
		renderer.dispose();
		if (!canvas.isConnected) {
			renderer.forceContextLoss();
		}
	}

	/** Puts the field on the map as the map stands now. */
	function place() {
		const { group } = mapSet;
		if (!group) {
			return;
		}
		const [x, y, z] = DEFENCE_PLACE.at;
		field.position.copy(group.localToWorld(new THREE.Vector3(x, y, z)));
		field.quaternion
			.copy(group.quaternion)
			.multiply(
				new THREE.Quaternion().setFromAxisAngle(
					new THREE.Vector3(0, 1, 0),
					DEFENCE_PLACE.turn
				)
			);
		field.updateMatrixWorld(true);
		makeRoom(THREE, group, field);
	}

	function light(theme: FarmTheme) {
		const look = LOOKS[theme];
		renderer.toneMappingExposure = look.exposure;
		scene.backgroundIntensity = look.air;
		hemi.intensity = look.sky;
		sun.intensity = look.sun;
		fill.intensity = look.fill;
		rim.intensity = look.rim;
		const target = toWorld(middle);
		for (const lamp of [fill, rim, sun]) {
			lamp.target.position.copy(target);
		}
		fill.position.copy(toWorld([middle[0] + 4, 9, middle[2] + 12]));
		rim.position.copy(toWorld([middle[0] - 5, 7, middle[2] - 11]));
		fx.setShade(new THREE.Color(AIR[theme]));
		land?.setTheme(theme);
		const here = mapSet.lightAt([target.x, target.y, target.z], 1);
		if (here) {
			hemi.color.set(here.ambient).lerp(new THREE.Color(0xff_ff_ff), look.wash);
			sun.color.set(here.sun.color);
			sun.position
				.copy(target)
				.addScaledVector(
					new THREE.Vector3(...here.sun.direction).normalize(),
					-25
				);
		}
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
		light(theme);
	}

	/** Sets the canvas's size, which empties it: only when it changed. */
	function resize() {
		renderer.setPixelRatio(sharp);
		renderer.setSize(size.width, size.height, false);
	}

	function frame(width: number, height: number): string {
		size.width = Math.max(1, width);
		size.height = Math.max(1, height);
		const aspect = size.width / size.height;
		const shot = aspect > WIDE ? SHOTS.desk : SHOTS.phone;
		sharp ||= Math.min(
			window.devicePixelRatio,
			phone ? SHARP.phone : SHARP.desk
		);
		resize();
		const { at, way } = fitCamera(shot, aspect);
		home.at.copy(toWorld(at));
		home.look.copy(toWorld([at[0] + way[0], at[1] + way[1], at[2] + way[2]]));
		camera.fov = shot.fov;
		pixels = metrePixels(shot, at, size.height);
		camera.aspect = aspect;
		// Harvest's trees and roofs between the camera and the field are cut
		// away by the near end of its view.
		camera.near = Math.max(
			0.5,
			Math.min(
				...SCENE_CORNERS.map(
					([x, y, z]) =>
						(x - at[0]) * way[0] + (y - at[1]) * way[1] + (z - at[2]) * way[2]
				)
			) - 0.6
		);
		camera.updateProjectionMatrix();
		aim(0);
		const clip = new THREE.Matrix4()
			.copy(camera.projectionMatrix)
			.multiply(camera.matrixWorldInverse)
			.multiply(field.matrixWorld);
		draw(0);
		return groundTransform(clip.elements, size.width, size.height);
	}

	function aim(shake: number) {
		camera.position.copy(home.at);
		camera.up.set(0, 1, 0);
		camera.lookAt(home.look);
		if (shake > 0) {
			const by = shake * shake * 0.16;
			camera.position.y += Math.sin(elapsed * 71) * by;
			camera.position.x += Math.sin(elapsed * 53) * by;
			camera.position.z += Math.cos(elapsed * 61) * by;
		}
		camera.updateMatrixWorld(true);
	}

	/** The camera's turn, seen from the field. */
	const facing = new THREE.Quaternion();
	function draw(dt: number) {
		elapsed += dt;
		shaking = Math.max(0, shaking - dt * 1.8);
		aim(still ? 0 : shaking);
		facing.copy(field.quaternion).invert().multiply(camera.quaternion);
		marks.start(facing, pixels);
		crops?.step(dt, elapsed, marks);
		robots.step(dt, marks);
		marks.end();
		land?.step(dt);
		fx.step(dt);
		blobs.start();
		robots.shadows((x, z, wide) => {
			blobs.add(
				blobAt.makeScale(wide * 1.15, 1, wide * 0.85).setPosition(x, 0.035, z)
			);
		});
		blobs.end();
		renderer.render(scene, camera);
	}

	/** Draws fewer pixels, then no sun's shadow, on a device that is slow. */
	function lighten(spent: number) {
		pace.frames += 1;
		pace.spent += Math.min(spent, HITCH_MS);
		if (pace.frames < MEASURED) {
			return;
		}
		const slow = pace.spent / pace.frames > SLOW_MS;
		pace.frames = 0;
		pace.spent = 0;
		if (!slow) {
			return;
		}
		if (sharp > 1) {
			sharp = Math.max(1, sharp * 0.8);
			resize();
		} else if (sun.shadow.autoUpdate) {
			// Without `castShadow` every shader would have to be made again.
			sun.shadow.autoUpdate = false;
			sun.shadow.intensity = 0;
		}
	}

	function loop() {
		const now = performance.now();
		const spent = now - before;
		if (spent < (phone ? PACE.phone : PACE.desk)) {
			return;
		}
		before = now;
		lighten(spent);
		draw(Math.min(0.1, spent / 1000));
	}

	function set(view: DefenceView) {
		if (view === last) {
			return;
		}
		// Off the screen nothing is drawn, so nothing is played there either: the
		// shots and blasts would all go off at once when the field comes back.
		if (running && last && !isNewRun(last, view)) {
			const changes = changesBetween(last, view);
			crops?.play(changes, robots.find);
			robots.play(changes);
			for (const { lane } of changes.breached) {
				land?.hit(lane);
				shaking = 1;
			}
			if (changes.brokenRobots.some(({ kind }) => kind === "giant")) {
				shaking = Math.max(shaking, 0.8);
			}
			if (changes.brokenCrops.some(({ kind }) => kind === "pumpkin")) {
				shaking = Math.max(shaking, 0.6);
			}
		}
		last = view;
		land?.setBarn(view.barn);
		crops?.set(view.crops, view.robots);
		robots.set(view);
	}

	let pictures: CropPictures = {};
	let crops: Awaited<ReturnType<typeof createDefenceCrops>> | null = null;
	let land: Awaited<ReturnType<typeof createDefenceLand>> | null = null;
	let maps: Awaited<ReturnType<typeof fetchMaps>> = [];
	try {
		const first = robots.load(ROBOTS_BY_WAVE.slice(0, FIRST_KINDS));
		const flying = Promise.all(
			Object.values(FLYING).map((model) => fx.warm(model))
		);
		first.catch(() => undefined);
		flying.catch(() => undefined);
		const list = fetchMaps(base);
		list.catch(() => undefined);
		crops = await createDefenceCrops(THREE, field, stock, fx, {
			shadows: !phone,
			still,
		});
		pictures = await takeCropPictures(THREE, {
			canvas,
			crops,
			hemi,
			renderer,
			scene,
			sun,
		});
		maps = await list;
		await setTheme(options.theme);
		land = await createDefenceLand(kit, models, field, fx, {
			calm: phone || still,
			still,
			theme: options.theme,
		});
		await Promise.all([first, flying]);
		// The first frame would stand still for all of it.
		await warmUp.warm(scene, true);
	} catch (error) {
		dispose();
		throw error;
	}

	/** The rest comes while the first waves are played. */
	async function loadRest() {
		for (const kind of ROBOTS_BY_WAVE) {
			// biome-ignore lint/performance/noAwaitInLoops: one kind at a time, in the order they come, so the first ones are never late
			await robots.load([kind]);
			await Promise.all(ROBOT_LOOKS[kind].gibs.map((model) => fx.warm(model)));
			await warmUp.warm(field);
		}
		await Promise.all(PUMPKIN_PIECES.map((model) => fx.warm(model)));
		await warmUp.warm(field);
	}
	loadRest().catch((error: unknown) => {
		console.warn("Some of the robots did not load:", error);
	});

	return {
		dispose,
		frame,
		get pictures() {
			return pictures;
		},
		run(on) {
			if (on === running) {
				return;
			}
			running = on;
			before = performance.now();
			renderer.setAnimationLoop(on ? loop : null);
		},
		set,
		async setTheme(theme) {
			await setTheme(theme);
			// The field may stand elsewhere in the other map's space.
			frame(size.width, size.height);
		},
	};
}
