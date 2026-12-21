// One present on one small WebGL canvas: the renderer, a soft room light,
// the camera, the present (./present-mesh.ts) and what rises out of it
// (./reward-mesh.ts), with the box lit inside in the reward's colour. It
// draws only while something moves, on screen and in a visible tab, at a
// capped pixel ratio, and frees the GPU on dispose.
// Loaded on demand by ./gift-3d.tsx, together with three.js.

import type { StageKit } from "@hype/tf-stage";

import { BOX, buildPresent, type PresentMesh } from "./present-mesh";
import { rewardGlow } from "./reward-colour";
import { type GiftReward, rewardKey } from "./reward-kind";
import { buildReward, type RewardMesh } from "./reward-mesh";
import {
	type GiftPhase,
	type GiftPose,
	giftPose,
	type RewardPose,
	rewardClock,
	rewardPose,
	samePose,
} from "./timeline";
import type { GiftWrap } from "./wraps";

/**
 * `box`: the present fills the canvas. `stage`: room above it for the
 * reward to rise into, and beside it for the lid.
 */
export type GiftFraming = "box" | "stage";

export interface GiftSceneOptions {
	/** Wrapped paper only, no ribbon or bow. */
	bare?: boolean;
	calm: boolean;
	canvas: HTMLCanvasElement;
	framing: GiftFraming;
	kit: StageKit;
	wrap: GiftWrap;
}

export interface GiftScene {
	dispose: () => void;
	/** The canvas's size in CSS pixels (sets the camera to fit). */
	resize: (width: number, height: number) => void;
	setPhase: (phase: GiftPhase) => void;
	/** Resolves once the reward is built (or failed, leaving none). */
	setReward: (reward: GiftReward | null) => Promise<void>;
	setVisible: (visible: boolean) => void;
}

/** What the camera keeps in view: centre height and half sizes, box units. */
const VIEWS: Record<GiftFraming, { halfH: number; halfW: number; y: number }> =
	{
		box: { halfH: 0.78, halfW: 1.02, y: 0.6 },
		stage: { halfH: 1.25, halfW: 1.4, y: 1.05 },
	};
const FOV = 28;
/** The camera looks from the front, a little from the right and above. */
const LOOK = { x: 0.42, y: 0.5, z: 1 } as const;
/** How far up the reward rises, from inside the box to over it. */
const RISE = { from: 0.15, to: BOX.h + 0.55 } as const;

/** Pixel ratio cap: phones draw fewer pixels. */
function pixelRatio(): number {
	const phone = window.matchMedia("(pointer: coarse)").matches;
	return Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 2);
}

export function createGiftScene(options: GiftSceneOptions): GiftScene {
	const { kit, canvas, calm, framing } = options;
	const { THREE } = kit;

	const renderer = new THREE.WebGLRenderer({
		alpha: true,
		antialias: true,
		canvas,
		powerPreference: "low-power",
	});
	renderer.setPixelRatio(pixelRatio());
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.05;
	renderer.setClearColor(0x00_00_00, 0);

	const scene = new THREE.Scene();
	const pmrem = new THREE.PMREMGenerator(renderer);
	const room = new kit.RoomEnvironment();
	const environment = pmrem.fromScene(room, 0.04).texture;
	room.dispose();
	pmrem.dispose();
	scene.environment = environment;
	scene.environmentIntensity = 0.55;

	scene.add(new THREE.HemisphereLight("#fff3df", "#28324a", 0.9));
	const keyLight = new THREE.DirectionalLight("#ffe6c4", 2.1);
	keyLight.position.set(-2.2, 3.4, 2.6);
	const rim = new THREE.DirectionalLight("#9fc3ff", 1.1);
	rim.position.set(2.6, 2, -2.4);
	scene.add(keyLight, rim);

	const present: PresentMesh = buildPresent(kit, options.wrap, options.bare);
	scene.add(present.group);

	const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 40);
	const view = VIEWS[framing];
	const target = new THREE.Vector3(0, view.y, 0);
	const look = new THREE.Vector3(LOOK.x, LOOK.y, LOOK.z).normalize();

	function frame(aspect: number) {
		const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
		const distance =
			Math.max(view.halfH / tan, view.halfW / (tan * Math.max(aspect, 0.1))) +
			BOX.d;
		camera.aspect = aspect;
		camera.position.copy(target).addScaledVector(look, distance);
		camera.lookAt(target);
		camera.updateProjectionMatrix();
	}
	frame(1);

	const now = () => performance.now() / 1000;
	let phase: GiftPhase = "idle";
	let phaseStart = now();
	let reward: { key: string; mesh: RewardMesh; since: number } | null = null;
	let rewardWanted = "";
	let lastPose: GiftPose | null = null;
	let lastReward: RewardPose | null = null;
	let dirty = true;
	let visible = false;
	let disposed = false;
	let raf = 0;

	function draw() {
		raf = 0;
		if (disposed || !visible || document.hidden) {
			return;
		}
		const t = now();
		const pose = giftPose(phase, t - phaseStart, calm);
		const shown = rewardPose(
			reward ? rewardClock(t, phase, phaseStart, reward.since) : null,
			calm
		);
		const changed =
			dirty ||
			!(lastPose && samePose(pose, lastPose)) ||
			!(lastReward && samePose(shown, lastReward));
		if (changed) {
			present.apply(pose);
			if (reward) {
				const { group, setOpacity } = reward.mesh;
				group.position.y = RISE.from + (RISE.to - RISE.from) * shown.rise;
				group.rotation.y = shown.spin;
				setOpacity(shown.opacity);
			}
			renderer.render(scene, camera);
			lastPose = pose;
			lastReward = shown;
			dirty = false;
		}
		raf = requestAnimationFrame(draw);
	}

	function wake() {
		if (!raf && visible && !disposed && !document.hidden) {
			raf = requestAnimationFrame(draw);
		}
	}

	const onVisibility = () => wake();
	document.addEventListener("visibilitychange", onVisibility);

	function dropReward() {
		if (reward) {
			scene.remove(reward.mesh.group);
			reward.mesh.dispose();
			reward = null;
			dirty = true;
		}
	}

	return {
		dispose() {
			disposed = true;
			if (raf) {
				cancelAnimationFrame(raf);
			}
			document.removeEventListener("visibilitychange", onVisibility);
			dropReward();
			present.dispose();
			environment.dispose();
			renderer.dispose();
			renderer.forceContextLoss();
		},
		resize(width, height) {
			if (width <= 0 || height <= 0) {
				return;
			}
			renderer.setSize(width, height, false);
			frame(width / height);
			dirty = true;
			wake();
		},
		setPhase(next) {
			if (next === phase) {
				return;
			}
			phase = next;
			phaseStart = now();
			dirty = true;
			wake();
		},
		async setReward(next) {
			const key = rewardKey(next);
			if (reward?.key === key || (rewardWanted === key && key !== "")) {
				return;
			}
			rewardWanted = key;
			dropReward();
			// The light inside takes the reward's colour as soon as it is known,
			// before its model or card is built.
			present.setGlow(rewardGlow(next));
			dirty = true;
			wake();
			if (!next) {
				return;
			}
			let mesh: RewardMesh;
			try {
				mesh = await buildReward(kit, next);
			} catch {
				return;
			}
			// Asked for something else meanwhile, or gone.
			if (disposed || rewardWanted !== key) {
				mesh.dispose();
				return;
			}
			dropReward();
			mesh.setOpacity(0);
			scene.add(mesh.group);
			reward = { key, mesh, since: now() };
			dirty = true;
			wake();
		},
		setVisible(next) {
			visible = next;
			dirty = true;
			wake();
		},
	};
}
