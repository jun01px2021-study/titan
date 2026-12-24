// One merc on one canvas: a TF2 class model wearing real TF2 items, standing
// in TF2's stand pose for the weapon in its hands and breathing, seen from
// the three-quarter view of the game's loadout screen. Framework free: a page
// creates the stage on a canvas, hands it a merc, and disposes it.
//
//   const stage = await createMercStage(canvas);
//   await stage.setMerc({ cls: "soldier", items: ["player/items/soldier/soldier_hat"] });
//   stage.dispose();

import type { TfClass } from "@hype/tf-equipped";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";

import { actClip } from "./act-clip";
import { CLASS_HEIGHTS, CLASS_YAW, ROBOT_HEIGHTS, STAGE_YAW } from "./classes";
import { createClipLibrary } from "./clips";
import { createCloseUp } from "./close-up";
import { cutHead, type HeadView, headFrame } from "./head-view";
import type { LightId } from "./lighting";
import { actOf } from "./merc-act";
import { type BuiltMerc, buildMerc, type MercPose } from "./merc-build";
import { closerFrame, mercFrame } from "./merc-frame";
import { loadJump, type MercJump, startJump } from "./merc-jump";
import type { MercFigure, MercRobot, MercSpec } from "./merc-spec";
import { mercFloor, SHADOW_DEEP } from "./room";
import {
	createStageCore,
	prefersReducedMotion,
	type StageCoreOptions,
} from "./stage-core";
import { fetchStances, type Stances, stanceFor } from "./stance";
import { createTurner } from "./turn";
import { type UnusualEffectId, unusualId } from "./unusual-ids";
import { haloReach, type UnusualHalo, unusualHalo } from "./unusual-sprite";

export interface MercStageOptions extends StageCoreOptions {
	/** For a cut-out picture (apps/web/scripts/wardrobe-art): no shadow and no
	 * light under his feet, and the camera far enough back that arms and legs
	 * stay in view in any clip. Off by default. */
	cutout?: boolean;
	/** Stands him on the bottom edge of the canvas: a level camera puts the
	 * front of his soles on the edge, for every class, pose, weapon and
	 * canvas size, so a page can stand the canvas on something (a podium
	 * block) and draw his shadow there; the stage draws none. Off by
	 * default: the loadout's view, his feet some way above the bottom. */
	grounded?: boolean;
	/** Drag to turn, click to jump. On by default. */
	interactive?: boolean;
	/** Called with who stands there, just before "ready", and again when the
	 * canvas changes size. */
	onFigure?: (figure: MercFigure) => void;
	/** Called as the stage loads a merc, shows it, or fails to (with why). */
	onState?: (state: "loading" | "ready" | "failed", error?: unknown) => void;
	/** Holds still: no breathing, no clip, no spin,
	 * no jump. Follows the user's
	 * prefers-reduced-motion setting by default. */
	reducedMotion?: boolean;
	/** Classes keep their size next to each other (a Scout is shorter than a
	 * Heavy) when the view frames every class alike. On by default. */
	relativeHeights?: boolean;
}

export interface MercStage {
	dispose: () => void;
	/** Jumps on the spot and lands. The first jump loads the class's clips
	 * and spins him while they come in; a head, or a class without them,
	 * only spins. */
	jump: () => Promise<void>;
	/** Goes in on his face and chest, or back out to all of him; it stays so
	 * for the next merc. A head is close already. */
	setCloseUp: (close: boolean) => void;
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
/** The same for a cut-out, with room for raised arms and kicks. */
const CUTOUT_HEIGHT = 1.65;
/** The same for a taunt: most arms and kicks stay in, and he stays big. */
const TAUNT_HEIGHT = 1.35;
const FOV = 24;
/** How fast his shadow fades as he rises, over his height. */
const SHADE_LIFT = 2;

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
	const floor =
		options.grounded || options.cutout ? null : mercFloor(THREE, turntable);

	const turns = options.interactive ?? true;
	const turner = createTurner(canvas, STAGE_YAW, turns, reducedMotion, () => {
		jump();
	});
	const library = createClipLibrary(base, load, core.classModel);
	const closeUp = createCloseUp(reducedMotion);
	let disposed = false;
	let token = 0;
	/** The jump he is in, and how high the camera stands without it. */
	let jumping: MercJump | null = null;
	let eye = 0;
	/** The canvas shows an older picture than the scene. */
	let dirty = true;
	let current: {
		built: BuiltMerc;
		cls: TfClass;
		halo: UnusualHalo | null;
		head: HeadView | null;
		/** His jump, loaded on the first one; null in it when he has none. */
		jumps: ReturnType<typeof loadJump> | null;
		pose: MercPose;
		robot: MercRobot | null;
		/** The height his view holds, for one of normal size. */
		room: number;
		unusual: UnusualEffectId | null;
	} | null = null;

	/** How tall he stands in the scene. */
	function tallOf({
		cls,
		robot,
	}: {
		cls: TfClass;
		robot?: MercRobot | null;
	}): number {
		const heights = robot ? ROBOT_HEIGHTS : CLASS_HEIGHTS;
		return (relative ? heights[cls] : 1) * (robot?.scale ?? 1);
	}

	/** Tells the page who stands there, as the camera sees him now. */
	function tellFigure() {
		if (!(current && options.onFigure)) {
			return;
		}
		const { robot } = current;
		let normalTop: number | null = null;
		if (robot && robot.scale !== 1) {
			camera.updateMatrixWorld();
			const top = new THREE.Vector3(0, tallOf(current) / robot.scale, 0);
			normalTop = (1 - top.project(camera).y) / 2;
		}
		options.onFigure({ normalTop, robot });
	}

	function place() {
		if (!current) {
			return;
		}
		const { built, head } = current;
		const scale = built.height > 0 ? tallOf(current) / built.height : 1;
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
		aim();
	}

	/** Stands the camera where it sees him. */
	function aim() {
		dirty = true;
		const scale = turntable.scale.x;
		if (current?.head) {
			const { distance, x, y } = headFrame(current.head, {
				aspect: camera.aspect,
				effect: current.unusual ? haloReach(current.built.height) : null,
				fov: FOV,
				scale,
				turns,
			});
			camera.position.set(x, y, distance);
			eye = y;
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
		const whole = mercFrame({
			aspect: camera.aspect,
			fov: FOV,
			ground: options.grounded ? { reach } : undefined,
			// A giant is framed from further back, all of him in view.
			height:
				(options.cutout ? CUTOUT_HEIGHT : (current?.room ?? FRAME_HEIGHT)) *
				Math.max(1, current?.robot?.scale ?? 1),
			width: current ? current.built.width * scale : 0,
		});
		const { position, target } = closerFrame(whole, {
			aspect: camera.aspect,
			fov: FOV,
			height: current ? tallOf(current) : 1,
			near: closeUp.near(),
		});
		camera.position.set(...position);
		[, eye] = position;
		camera.lookAt(...target);
		camera.updateProjectionMatrix();
	}

	// A new size empties the canvas after the frame's own draw, so he is drawn
	// again at once, or he would blink.
	const resizeObserver = new ResizeObserver(() => {
		frame();
		tellFigure();
		renderer.render(scene, camera);
	});
	resizeObserver.observe(canvas);
	let visible = true;
	const intersection = new IntersectionObserver(([entry]) => {
		visible = Boolean(entry?.isIntersecting);
	});
	intersection.observe(canvas);
	const onRestored = () => {
		dirty = true;
	};
	canvas.addEventListener("webglcontextrestored", onRestored);

	/** Moves a jump on. The camera goes half of the way up with him, so a
	 * tall hat stays in view, and all of it in a close-up; grounded, his feet
	 * leave the edge he stands on and there is room over his head already. */
	function jumpOn(delta: number) {
		if (!(jumping && current)) {
			return;
		}
		const lift = jumping.step(delta);
		if (lift === null) {
			jumping = null;
		}
		const up = lift ?? 0;
		const rise = up * current.built.height * turntable.scale.x;
		const follow = options.grounded ? 0 : 0.5;
		camera.position.y = eye + rise * Math.max(follow, closeUp.near());
		floor?.shade(1 - up * SHADE_LIFT);
	}

	/** Ends a jump where he stands, before he changes. */
	function endJump() {
		jumping?.stop();
		jumping = null;
		camera.position.y = eye;
		floor?.shade(1);
	}

	async function jump(): Promise<void> {
		const entry = current;
		if (reducedMotion || jumping || !entry) {
			return;
		}
		if (entry.head) {
			turner.spin();
			return;
		}
		if (!entry.jumps) {
			// Something to see while the clips load.
			turner.spin();
			entry.jumps = loadJump(library, entry.cls, entry.pose).catch(() => null);
		}
		const clips = await entry.jumps;
		if (disposed || entry !== current || jumping) {
			return;
		}
		if (clips) {
			jumping = startJump(THREE, entry.built, clips);
		} else {
			turner.spin();
		}
	}

	const clock = new THREE.Clock();
	renderer.setAnimationLoop(() => {
		const delta = Math.min(clock.getDelta(), 0.1);
		if (!visible || document.hidden) {
			return;
		}
		const yaw = turner.step(delta);
		if (closeUp.step(delta)) {
			aim();
		}
		// Holding still, the same picture is not drawn over and over.
		if (reducedMotion && !dirty && yaw === turntable.rotation.y) {
			return;
		}
		turntable.rotation.y = yaw;
		if (current) {
			if (jumping) {
				jumpOn(delta);
			} else {
				current.built.animate(delta, clock.elapsedTime);
			}
			current.halo?.update(reducedMotion ? 0 : clock.elapsedTime, camera);
		}
		dirty = false;
		renderer.render(scene, camera);
	});

	function release(entry: NonNullable<typeof current>) {
		entry.halo?.dispose();
		entry.head?.release();
		entry.built.release();
	}

	/** Puts a built merc on the turntable in place of the one before. */
	function show(built: BuiltMerc, spec: MercSpec, robot: MercRobot | null) {
		endJump();
		if (current) {
			release(current);
		}
		const yaw = spec.yaw ?? CLASS_YAW[spec.cls] ?? STAGE_YAW;
		const effect = unusualId(spec.unusual) ?? null;
		const head = spec.view === "head" ? cutHead(THREE, built, yaw) : null;
		turntable.add(built.root);
		current = {
			built,
			cls: spec.cls,
			halo: null,
			head,
			jumps: null,
			pose: spec.act ? "idle" : (spec.pose ?? "primary"),
			robot,
			room: spec.act?.taunt ? TAUNT_HEIGHT : FRAME_HEIGHT,
			unusual: effect,
		};
		place();
		if (effect && built.head) {
			current.halo = unusualHalo(
				THREE,
				effect,
				built.head,
				tallOf(current),
				scene
			);
		}
		turner.setYaw(yaw);
	}

	/** The model to build him from. A robot has no clips of its own to stand
	 * in, so one without a stand pose, like one that did not load, is the
	 * class himself. */
	async function bodyOf(
		{ cls, robot }: MercSpec,
		posed: () => Promise<boolean>
	): Promise<{ gltf: GLTF; robot: MercRobot | null }> {
		if (robot) {
			const [gltf, stands] = await Promise.all([
				core.robotModel(cls, robot.giant).catch(() => null),
				posed(),
			]);
			if (gltf && stands) {
				return { gltf, robot };
			}
		}
		return { gltf: await core.classModel(cls), robot: null };
	}

	/** Everything a merc is built from, loaded side by side. */
	function loadParts(spec: MercSpec, pose: MercPose) {
		const stances = fetchStances(base, spec.cls).catch(
			(): Stances | null => null
		);
		const act = spec.act
			? actClip(THREE, library, spec.cls, spec.act)
			: Promise.resolve(null);
		const posed = async () => {
			const stands = await stances;
			return Boolean((await act) ?? (stands && stanceFor(stands, pose)));
		};
		return Promise.all([
			bodyOf(spec, posed),
			stances,
			core.skins.skin(spec.team ?? "red"),
			act,
		]);
	}

	async function setMerc(spec: MercSpec): Promise<boolean> {
		token += 1;
		const mine = token;
		const live = () => !disposed && mine === token;
		options.onState?.("loading");
		try {
			const pose = spec.pose ?? "primary";
			const [{ gltf, robot }, stances, skin, act] = await loadParts(spec, pose);
			if (!live()) {
				return false;
			}
			const items = (spec.items ?? []).map((item) =>
				typeof item === "string" ? { model: item } : item
			);
			const built = await buildMerc({
				act: actOf(spec.act, act, reducedMotion),
				base,
				gltf,
				items,
				kit,
				load,
				pose,
				// A head moving on its cut neck would leave its own cut.
				reducedMotion: reducedMotion || spec.view === "head",
				skin,
				stances,
			});
			if (!live()) {
				built.release();
				return false;
			}
			show(built, spec, robot);
			tellFigure();
			options.onState?.("ready");
			return true;
		} catch (error) {
			if (live()) {
				options.onState?.("failed", error);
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
			canvas.removeEventListener("webglcontextrestored", onRestored);
			turner.dispose();
			if (current) {
				release(current);
				current = null;
			}
			floor?.dispose();
			core.dispose();
		},
		jump,
		setCloseUp(close) {
			closeUp.set(close);
			aim();
		},
		setLight(light) {
			core.lighting.set(light);
			dirty = true;
		},
		setMerc,
		setPose(pose) {
			if (current && !current.head) {
				endJump();
				current.pose = pose;
				current.jumps = null;
				current.room = FRAME_HEIGHT;
				current.built.pose(pose);
				place();
			}
		},
		setYaw: turner.setYaw,
		spin: turner.spin,
	};
}
