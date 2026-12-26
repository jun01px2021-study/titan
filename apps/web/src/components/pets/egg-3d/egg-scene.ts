// One pet egg on one small WebGL canvas (#2001). It turns slowly and follows a
// drag, draws only while it is on the screen in a visible tab, and frees the
// GPU on dispose. Loaded on demand by ./egg-stage.tsx, with three.js.
import type { StageKit } from "@hype/tf-stage";
import type * as Three from "three";

import type { EggLook } from "./egg-looks";
import { buildPetEgg } from "./egg-model";

export interface EggScene {
	dispose: () => void;
	/** Turn the egg by hand, by so many CSS pixels. */
	drag: (pixels: number) => void;
	/** The canvas's size in CSS pixels. */
	resize: (width: number, height: number) => void;
	setVisible: (visible: boolean) => void;
}

const FOV = 24;
/** Radians a second, and radians for each pixel of a drag. */
const SPIN = 0.5;
const DRAG = 0.01;
/** Seconds without a drag before it turns by itself again. */
const REST = 2;
/**
 * Half the height the camera keeps in view, with some air round the egg, and
 * the middle of it: the nest reaches further down than the egg goes up.
 */
const HALF = 1.35;
const MIDDLE = -0.2;

/** Phones draw fewer pixels. */
const pixelRatio = (): number =>
	Math.min(
		window.devicePixelRatio || 1,
		window.matchMedia("(pointer: coarse)").matches ? 1.5 : 2
	);

function release(root: Three.Object3D) {
	root.traverse((part) => {
		const { geometry, material } = part as Partial<Three.Mesh>;
		geometry?.dispose();
		for (const paint of [material ?? []].flat()) {
			(paint as Three.MeshStandardMaterial).map?.dispose();
			paint.dispose();
		}
	});
}

export function createEggScene({
	calm,
	canvas,
	kit,
	look,
}: {
	/** Reduced motion: it only turns when it is dragged. */
	calm: boolean;
	canvas: HTMLCanvasElement;
	kit: StageKit;
	look: EggLook;
}): EggScene {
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
	renderer.setClearColor(0x00_00_00, 0);

	// The light of the item pictures (scripts/item-art/item-art-stage.js).
	const scene = new THREE.Scene();
	const pmrem = new THREE.PMREMGenerator(renderer);
	const room = new kit.RoomEnvironment();
	const environment = pmrem.fromScene(room, 0.04).texture;
	room.dispose();
	pmrem.dispose();
	scene.environment = environment;
	scene.environmentIntensity = 0.4;
	const key = new THREE.DirectionalLight("#ffecd2", 2.4);
	key.position.set(-2.5, 3.2, 4);
	const rim = new THREE.DirectionalLight("#ffe6c0", 1.2);
	rim.position.set(2.5, 2.5, -3);
	scene.add(key, rim, new THREE.HemisphereLight("#fff4e4", "#3a302c", 0.7));

	const egg = buildPetEgg(THREE, look);
	const tilt = new THREE.Group();
	tilt.rotation.x = 0.2;
	tilt.add(egg);
	scene.add(tilt);

	const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 20);
	camera.position.set(
		0,
		MIDDLE,
		HALF / Math.tan(THREE.MathUtils.degToRad(FOV / 2))
	);

	let raf = 0;
	let last = 0;
	let restUntil = 0;
	let visible = false;
	let disposed = false;

	function draw(time: number) {
		raf = 0;
		if (disposed || !visible || document.hidden) {
			last = 0;
			return;
		}
		const seconds = last ? Math.min(0.1, (time - last) / 1000) : 0;
		last = time;
		if (!calm && time >= restUntil) {
			egg.rotation.y += seconds * SPIN;
		}
		renderer.render(scene, camera);
		if (!calm) {
			raf = requestAnimationFrame(draw);
		}
	}
	function wake() {
		if (!(raf || disposed)) {
			raf = requestAnimationFrame(draw);
		}
	}
	document.addEventListener("visibilitychange", wake);

	return {
		dispose() {
			disposed = true;
			cancelAnimationFrame(raf);
			document.removeEventListener("visibilitychange", wake);
			release(scene);
			environment.dispose();
			renderer.dispose();
			renderer.forceContextLoss();
		},
		drag(pixels) {
			egg.rotation.y += pixels * DRAG;
			restUntil = performance.now() + REST * 1000;
			wake();
		},
		resize(width, height) {
			if (width > 0 && height > 0) {
				renderer.setSize(width, height, false);
				camera.aspect = width / height;
				camera.updateProjectionMatrix();
				wake();
			}
		},
		setVisible(next) {
			visible = next;
			wake();
		},
	};
}
