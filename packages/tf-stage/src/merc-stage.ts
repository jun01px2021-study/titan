// One merc on one canvas: a TF2 class model wearing real TF2 items, standing
// in TF2's stand pose for the weapon in its hands and breathing, seen from
// the three-quarter view of the game's loadout screen. Framework free: a page
// creates the stage on a canvas, hands it a merc, and disposes it.
//
//   const stage = await createMercStage(canvas);
//   await stage.setMerc({ cls: "soldier", items: ["player/items/soldier/soldier_hat"] });
//   stage.dispose();

import type { TfClass } from "@hype/tf-equipped";

import { CLASS_HEIGHTS, CLASS_YAW, STAGE_YAW } from "./classes";
import type { StageItem } from "./dress";
import { cutHead, type HeadView, headFrame } from "./head-view";
import type { LightId } from "./lighting";
import { type BuiltMerc, buildMerc, type MercPose } from "./merc-build";
import { mercFrame } from "./merc-frame";
import { mercFloor, SHADOW_DEEP } from "./room";
import {
	createStageCore,
	prefersReducedMotion,
	type StageCoreOptions,
} from "./stage-core";
import { fetchStances, type Stances } from "./stance";
import type { TeamId } from "./team";
import { createTurner } from "./turn";
import { type UnusualEffectId, unusualId } from "./unusual-ids";
import { type UnusualHalo, unusualHalo } from "./unusual-sprite";

export interface MercStageOptions extends StageCoreOptions {
	/** Stands him on the bottom edge of the canvas: a level camera puts the
	 * front of his soles on the edge, for every class, pose, weapon and
	 * canvas size, so a page can stand the canvas on something (a podium
	 * block) and draw his shadow there; the stage draws none. Off by
	 * default: the loadout's view, his feet some way above the bottom. */
	grounded?: boolean;
	/** Drag to turn, click to spin. On by default. */
	interactive?: boolean;
	/** Called as the stage loads a merc, shows it, or fails to. */
	onState?: (state: "loading" | "ready" | "failed") => void;
	/** Holds still: no breathing, no clip, no spin. Follows the user's
	 * prefers-reduced-motion setting by default. */
	reducedMotion?: boolean;
	/** Classes keep their size next to each other (a Scout is shorter than a
	 * Heavy) when the view frames every class alike. On by default. */
	relativeHeights?: boolean;
}

export interface MercSpec {
	cls: TfClass;
	/** Items to put on, by TF2 model path or with paint and body groups. */
	items?: readonly (string | StageItem)[];
	/** The slot of the weapon in the merc's hands (primary, secondary,
	 * melee...), for its stand pose; or "idle" or "proud" to play the class
	 * model's own clip. "primary" by default. */
	pose?: MercPose;
	/** The team whose skin he and his items wear; RED by default. */
	team?: TeamId;
	/** An unusual effect over the head, by id or by TF2's particle id. */
	unusual?: UnusualEffectId | number;
	/** "head" shows the head alone, cut off below the jaw with what is worn
	 * on it, holding still (head-view.ts). The whole merc by default. */
	view?: "full" | "head";
	/** Radians about the upright; the loadout's three-quarter view by
	 * default. */
	yaw?: number;
}

export interface MercStage {
	dispose: () => void;
	/** Changes the light mood (Studio, 2Fort noon, Dusk, Spotlight). */
	setLight: (light: LightId) => void;
	/** Shows this merc once it is built; answers false if it could not be. */
	setMerc: (spec: MercSpec) => Promise<boolean>;
	/** Poses the merc on stage again, without rebuilding it. A head keeps
	 * its pose. */
	setPose: (pose: MercPose) => void;
	setYaw: (yaw: number) => void;
	/** Spins the merc once around. */
	spin: () => void;
}

/** The view frames the tallest class with a little room over his hat. */
const FRAME_HEIGHT = 1.1;
const FOV = 24;

export async function createMercStage(
	canvas: HTMLCanvasElement,
	options: MercStageOptions = {}
): Promise<MercStage> {
	const core = await createStageCore(canvas, FOV, options);
	const { base, camera, kit, load, renderer, scene } = core;
	const { THREE } = kit;
	const reducedMotion = options.reducedMotion ?? prefersReducedMotion();
	const relative = options.relativeHeights ?? true;

	const turntable = new THREE.Group();
	scene.add(turntable);
	// Grounded, the bottom edge cuts through the floor at his toes, so a
	// shadow would end in a straight line: the page's own floor (a podium's
	// top face) draws it instead.
	const floor = options.grounded ? null : mercFloor(THREE, turntable);

	const turns = options.interactive ?? true;
	const turner = createTurner(canvas, STAGE_YAW, turns, reducedMotion);
	let disposed = false;
	let token = 0;
	let current: {
		built: BuiltMerc;
		cls: TfClass;
		halo: UnusualHalo | null;
		head: HeadView | null;
		unusual: UnusualEffectId | null;
	} | null = null;

	function place() {
		if (!current) {
			return;
		}
		const { built, cls, head } = current;
		const tall = relative ? CLASS_HEIGHTS[cls] : 1;
		const scale = built.height > 0 ? tall / built.height : 1;
		turntable.scale.setScalar(scale);
		if (head) {
			floor?.hide();
		} else {
			floor?.place(built);
		}
		// All below the cut of a head stays undrawn.
		renderer.clippingPlanes = head
			? [new THREE.Plane(new THREE.Vector3(0, 1, 0), -head.cut * scale)]
			: [];
		frame();
	}

	function frame() {
		const { clientWidth, clientHeight } = canvas;
		if (!(clientWidth && clientHeight)) {
			return;
		}
		renderer.setSize(clientWidth, clientHeight, false);
		camera.aspect = clientWidth / clientHeight;
		const scale = turntable.scale.x;
		if (current?.head) {
			const { distance, x, y } = headFrame(current.head, {
				aspect: camera.aspect,
				effect: current.unusual !== null,
				fov: FOV,
				scale,
				turns,
			});
			camera.position.set(x, y, distance);
			camera.lookAt(x, y, 0);
			camera.updateProjectionMatrix();
			return;
		}
		// Grounded, the front of his soles touches the bottom edge (a model
		// without foot bones: half his footprint).
		const soles = current
			? (current.built.soles ?? (current.built.foot * SHADOW_DEEP) / 2)
			: 0;
		const reach = soles * scale;
		const { position, target } = mercFrame({
			aspect: camera.aspect,
			fov: FOV,
			ground: options.grounded ? { reach } : undefined,
			height: FRAME_HEIGHT,
			width: current ? current.built.width * scale : 0,
		});
		camera.position.set(...position);
		camera.lookAt(...target);
		camera.updateProjectionMatrix();
	}

	const resizeObserver = new ResizeObserver(frame);
	resizeObserver.observe(canvas);
	let visible = true;
	const intersection = new IntersectionObserver(([entry]) => {
		visible = Boolean(entry?.isIntersecting);
	});
	intersection.observe(canvas);

	const clock = new THREE.Clock();
	renderer.setAnimationLoop(() => {
		const delta = Math.min(clock.getDelta(), 0.1);
		if (!visible || document.hidden) {
			return;
		}
		turntable.rotation.y = turner.step(delta);
		if (current) {
			current.built.animate(delta, clock.elapsedTime);
			current.halo?.update(reducedMotion ? 0 : clock.elapsedTime, camera);
		}
		renderer.render(scene, camera);
	});

	function release(entry: NonNullable<typeof current>) {
		entry.halo?.dispose();
		entry.head?.release();
		entry.built.release();
	}

	/** Puts a built merc on the turntable in place of the one before. */
	function show(built: BuiltMerc, spec: MercSpec) {
		if (current) {
			release(current);
		}
		const yaw = spec.yaw ?? CLASS_YAW[spec.cls] ?? STAGE_YAW;
		const effect = unusualId(spec.unusual) ?? null;
		const head = spec.view === "head" ? cutHead(THREE, built, yaw) : null;
		turntable.add(built.root);
		current = { built, cls: spec.cls, halo: null, head, unusual: effect };
		place();
		if (effect && built.head) {
			current.halo = unusualHalo(
				THREE,
				effect,
				built.head,
				relative ? CLASS_HEIGHTS[spec.cls] : 1,
				scene
			);
		}
		turner.setYaw(yaw);
	}

	async function setMerc(spec: MercSpec): Promise<boolean> {
		token += 1;
		const mine = token;
		const live = () => !disposed && mine === token;
		options.onState?.("loading");
		try {
			const [gltf, stances, skin] = await Promise.all([
				core.classModel(spec.cls),
				fetchStances(base, spec.cls).catch((): Stances | null => null),
				core.skins.skin(spec.team ?? "red"),
			]);
			if (!live()) {
				return false;
			}
			const items = (spec.items ?? []).map((item) =>
				typeof item === "string" ? { model: item } : item
			);
			const built = await buildMerc({
				base,
				gltf,
				items,
				kit,
				load,
				pose: spec.pose ?? "primary",
				// A head moving on its cut neck would leave its own cut.
				reducedMotion: reducedMotion || spec.view === "head",
				skin,
				stances,
			});
			if (!live()) {
				built.release();
				return false;
			}
			show(built, spec);
			options.onState?.("ready");
			return true;
		} catch {
			if (live()) {
				options.onState?.("failed");
			}
			return false;
		}
	}

	return {
		dispose() {
			disposed = true;
			token += 1;
			resizeObserver.disconnect();
			intersection.disconnect();
			turner.dispose();
			if (current) {
				release(current);
				current = null;
			}
			floor?.dispose();
			core.dispose();
		},
		setLight: core.lighting.set,
		setMerc,
		setPose(pose) {
			if (current && !current.head) {
				current.built.pose(pose);
				place();
			}
		},
		setYaw: turner.setYaw,
		spin: turner.spin,
	};
}
