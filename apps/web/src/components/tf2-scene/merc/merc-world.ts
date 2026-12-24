/**
 * The 3D side of the merc scene: a TF2 map, a merc running round a ring on
 * it, the camera following, his sprite trail behind him and an emote over
 * his head. It knows no React; use-merc-world.ts drives it.
 */

import {
	createPlayStage,
	type PlayMerc,
	type PlayStage,
	type TeamId,
	type TfClass,
} from "@hype/tf-stage";
import type * as Three from "three";

import {
	gameTextureSize,
	loadMovingSprite,
	type MovingSprite,
} from "./moving-sprite";
import {
	cameraAt,
	groundAngles,
	groundAt,
	poseAt,
	RING,
	RUN_PLACE,
	runClip,
	runSpeed,
} from "./run-path";
import {
	createTrailState,
	hammerToMetres,
	lookRgb,
	lookSprite,
	PLUS_TRAIL,
	stepTrail,
	TRAIL,
	type TrailLook,
	type TrailSpec,
	type TrailState,
	trailSpec,
} from "./trail";
import { createTrailRibbon, type TrailRibbon } from "./trail-ribbon";

/** Spots round the ring whose ground is looked up once the map is in. */
const GROUND_SAMPLES = 24;
/** Ground further than this (metres) from the spot is a roof or a pit. */
const GROUND_REACH = 1.2;
/** The longest step one frame takes, so a stalled tab does not jump. */
const LONGEST_STEP = 0.1;
/** The still frame's steps through the trail's lifetime. */
const STILL_STEP = 1 / 60;
const FOV = 40;
/**
 * titan-effects/emote.sp: an env_sprite at scale 0.1 (its texture's size
 * times 0.1 units) and render mode 1, set 100 units over the player's
 * origin and then kept there on his head attachment. The material faces
 * the camera ($spriteorientation vp_parallel), as a three.js sprite does.
 */
const EMOTE = { rise: 100, scale: 0.1 } as const;

export interface MercPick {
	cls: TfClass;
	team: TeamId;
}

export interface MercWorld {
	dispose: () => void;
	/** Moves him on by `dt` seconds and draws. */
	draw: (dt: number) => void;
	/** Draws one frame with a full trail laid out behind him. */
	layStill: () => void;
	resize: (width: number, height: number) => void;
	/** Shows an emote's sprite over his head (null takes it off); resolves
	 * once its texture is in. */
	setEmote: (url: string | null) => Promise<void>;
	/** Swaps the merc; resolves once the new one is in. */
	setMerc: (pick: MercPick) => Promise<void>;
	/** Changes the trail's sprite and colour; resolves once its texture is
	 * in. The points already laid stay. */
	setTrail: (look: TrailLook) => Promise<void>;
}

function groundHeights(stage: PlayStage): number[] {
	const map = stage.liveMap();
	if (!map) {
		return [];
	}
	const { THREE } = stage;
	const caster = new THREE.Raycaster();
	const down = new THREE.Vector3(0, -1, 0);
	const from = new THREE.Vector3();
	const [cx, cz] = RING.centre;
	return groundAngles(GROUND_SAMPLES).map((angle) => {
		from.set(
			cx + RING.radius * Math.cos(angle),
			GROUND_REACH,
			cz + RING.radius * Math.sin(angle)
		);
		caster.set(from, down);
		caster.far = GROUND_REACH * 2;
		const [hit] = caster.intersectObject(map, true);
		return hit ? hit.point.y : 0;
	});
}

export async function createMercWorld(
	canvas: HTMLCanvasElement,
	start: { look: TrailLook; pick: MercPick },
	onProgress?: (done: number) => void
): Promise<MercWorld> {
	const stage = await createPlayStage(canvas, { fov: FOV });
	const { THREE } = stage;
	let merc: PlayMerc | null = null;
	let ribbon: TrailRibbon | null = null;
	let emote: Three.Sprite | null = null;
	let moving: MovingSprite | null = null;
	const textures = new Map<string, Promise<Three.Texture>>();
	let disposed = false;
	try {
		const problem = await stage.showMap(RUN_PLACE, [0, 0, 0], onProgress);
		if (problem) {
			throw new Error(problem);
		}
	} catch (error) {
		stage.dispose();
		throw error;
	}
	const heights = groundHeights(stage);
	const [cx, cz] = RING.centre;
	stage.relight([cx, groundAt(heights, 0), cz]);
	ribbon = createTrailRibbon(THREE);
	stage.scene.add(ribbon.mesh);

	let { pick } = start;
	let speed = runSpeed(pick.cls);
	let distance = 0;
	let now = 0;
	let trail: TrailState = createTrailState();
	let mercToken = 0;
	let wanted = "";
	let lookToken = 0;
	let emoteToken = 0;
	let spec: TrailSpec = PLUS_TRAIL;
	const rise = hammerToMetres(TRAIL.rise);

	function texture(url: string): Promise<Three.Texture> {
		let loading = textures.get(url);
		if (!loading) {
			loading = new THREE.TextureLoader().loadAsync(url).then((made) => {
				made.colorSpace = THREE.SRGBColorSpace;
				// The sprites carry no clamp flag, so they wrap as in game.
				made.wrapS = THREE.RepeatWrapping;
				made.wrapT = THREE.RepeatWrapping;
				made.needsUpdate = true;
				return made;
			});
			textures.set(url, loading);
		}
		return loading;
	}

	/** Moves the merc, camera and trail to where he is now. */
	function place() {
		const pose = poseAt(distance);
		const ground = groundAt(heights, pose.angle);
		if (merc) {
			merc.group.position.set(pose.x, ground, pose.z);
			merc.group.rotation.y = pose.heading;
		}
		const view = cameraAt(pose, groundAt(heights, 0));
		stage.camera.position.set(...view.position);
		stage.camera.lookAt(...view.target);
		moving?.show(now);
		emote?.position.set(pose.x, ground + hammerToMetres(EMOTE.rise), pose.z);
		const head = [pose.x, ground + rise, pose.z] as const;
		stepTrail(trail, head, now, spec);
		ribbon?.update(trail.points, head, now, stage.camera.position);
	}

	function advance(dt: number) {
		distance += speed * dt;
		now += dt;
		place();
	}

	async function setMerc(next: MercPick) {
		const key = `${next.cls}:${next.team}`;
		if (key === wanted) {
			return;
		}
		wanted = key;
		mercToken += 1;
		const mine = mercToken;
		const made = await stage
			.merc({ clip: runClip(next.cls), cls: next.cls, team: next.team })
			.catch((error: unknown) => {
				wanted = "";
				throw error;
			});
		if (disposed || mine !== mercToken) {
			made.dispose();
			return;
		}
		merc?.dispose();
		merc = made;
		pick = next;
		speed = runSpeed(pick.cls);
		place();
	}

	async function setTrail(look: TrailLook) {
		lookToken += 1;
		const mine = lookToken;
		const rgb = lookRgb(look);
		const next = trailSpec(look);
		const sprite = lookSprite(look);
		if (!sprite) {
			ribbon?.setLook(null, rgb, next);
			return;
		}
		const map = await texture(sprite);
		if (disposed || mine !== lookToken) {
			return;
		}
		if (next !== spec) {
			// Points laid with the other setup would live the wrong time.
			trail = createTrailState();
			spec = next;
		}
		ribbon?.setLook(map, rgb, next);
	}

	function dropEmote() {
		if (emote) {
			stage.scene.remove(emote);
			emote.material.dispose();
			emote = null;
		}
		moving?.dispose();
		moving = null;
	}

	async function setEmote(url: string | null) {
		emoteToken += 1;
		const mine = emoteToken;
		if (!url) {
			dropEmote();
			return;
		}
		// A picture that cannot be read frame by frame is shown standing still.
		const made = await loadMovingSprite(THREE, url).catch(() => null);
		if (disposed || mine !== emoteToken) {
			made?.dispose();
			return;
		}
		const map = made?.texture ?? (await texture(url));
		if (disposed || mine !== emoteToken) {
			return;
		}
		moving?.dispose();
		moving = made;
		if (!emote) {
			emote = new THREE.Sprite(
				new THREE.SpriteMaterial({ toneMapped: false, transparent: true })
			);
			stage.scene.add(emote);
		}
		emote.material.map = map;
		emote.material.needsUpdate = true;
		const { height, width } = map.image as { height: number; width: number };
		emote.scale.set(
			hammerToMetres(gameTextureSize(width) * EMOTE.scale),
			hammerToMetres(gameTextureSize(height) * EMOTE.scale),
			1
		);
		place();
	}

	await Promise.all([setMerc(pick), setTrail(start.look)]);

	return {
		dispose() {
			disposed = true;
			merc?.dispose();
			ribbon?.dispose();
			dropEmote();
			for (const loading of textures.values()) {
				loading.then((made) => made.dispose()).catch(() => undefined);
			}
			stage.dispose();
		},
		draw(dt) {
			const step = Math.min(Math.max(dt, 0), LONGEST_STEP);
			advance(step);
			stage.frame(step);
		},
		layStill() {
			trail = createTrailState();
			const steps = Math.ceil(spec.lifetime / STILL_STEP);
			for (let i = 0; i < steps; i += 1) {
				advance(STILL_STEP);
			}
			stage.frame(0);
		},
		resize: stage.resize,
		setEmote,
		setMerc,
		setTrail,
	};
}
