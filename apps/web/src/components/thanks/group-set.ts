// The set of the gathering's group photo (#1354), built from plain shapes:
// a snowfield that fades into the night, snowy risers for the back rows, a
// string of bulbs over everyone, two pines with stars, a dark wood behind, a
// few presents at the front and falling snow. Our own drawings in the Christmas Season's palette
// (xmas-season.css): pine, cranberry, candle gold, snow, frost, night, and
// titan blue for the bulbs. No orange.

import type { StageKit } from "@hype/tf-stage";
import type * as Three from "three";

import {
	buildPresent,
	type PresentMesh,
} from "@/components/xmas/gift-3d/present-mesh";
import { giftPose } from "@/components/xmas/gift-3d/timeline";
import { adventWrap } from "@/components/xmas/gift-3d/wraps";

/** The night the snowfield fades into: `--thx-night-low` in thanks.css. */
export const NIGHT = "#0b1628";
const SNOW = "#dbe7f3";
const PINE = "#15583c";
const PINE_DARK = "#0f4330";
const GOLD = "#f2c76b";
const BULBS = ["#e8385e", "#f2c76b", "#4bdeff", "#3fbf7f"] as const;
const FLAKES = 700;
/** Pines in the wood behind everyone. */
const WOOD = 22;
/** Metres from the group to where the night takes everything. */
const HAZE = 34;
const PRESENT_SCALE = 0.34;

/** Where the group stands, so the set can be built round it. */
export interface SetFrame {
	/** Half the group's width, risers included. */
	half: number;
	/** z of each row's line, front row first. */
	rows: readonly number[];
	/** Height of each riser step (metres). */
	step: number;
	/** Height of the tallest head. */
	top: number;
}

export interface GroupSet {
	dispose: () => void;
	/** Sets the night haze for a camera this far from the group: only what is
	 * behind them fades. */
	haze: (distance: number) => void;
	/** Moves the snow and twinkles the bulbs. `calm`: no motion. */
	tick: (dt: number, time: number, calm: boolean) => void;
}

function flakeTexture(THREE: typeof Three): Three.Texture {
	const size = 64;
	const canvas = document.createElement("canvas");
	canvas.width = size;
	canvas.height = size;
	const g = canvas.getContext("2d");
	if (g) {
		const glow = g.createRadialGradient(32, 32, 0, 32, 32, 32);
		glow.addColorStop(0, "rgba(255,255,255,1)");
		glow.addColorStop(0.45, "rgba(255,255,255,0.75)");
		glow.addColorStop(1, "rgba(255,255,255,0)");
		g.fillStyle = glow;
		g.fillRect(0, 0, size, size);
	}
	const texture = new THREE.CanvasTexture(canvas);
	texture.colorSpace = THREE.SRGBColorSpace;
	return texture;
}

/** Opaque in the middle, gone at the rim: the snowfield ends in the night
 * with no edge. */
function fieldFade(THREE: typeof Three): Three.Texture {
	const canvas = document.createElement("canvas");
	canvas.width = 256;
	canvas.height = 256;
	const g = canvas.getContext("2d");
	if (g) {
		const fade = g.createRadialGradient(128, 128, 0, 128, 128, 128);
		fade.addColorStop(0, "#fff");
		fade.addColorStop(0.3, "#fff");
		fade.addColorStop(0.75, "#000");
		fade.addColorStop(1, "#000");
		g.fillStyle = fade;
		g.fillRect(0, 0, 256, 256);
	}
	return new THREE.CanvasTexture(canvas);
}

/** A sagging string from `a` to `b`, `sag` metres down at its middle. */
function droop(
	THREE: typeof Three,
	a: Three.Vector3,
	b: Three.Vector3,
	sag: number,
	count: number
): Three.Vector3[] {
	return Array.from({ length: count }, (_, i) => {
		const k = i / (count - 1);
		const point = new THREE.Vector3().lerpVectors(a, b, k);
		point.y -= sag * 4 * k * (1 - k);
		return point;
	});
}

export function buildGroupSet(
	kit: StageKit,
	scene: Three.Scene,
	frame: SetFrame
): GroupSet {
	const { THREE } = kit;
	const root = new THREE.Group();
	root.name = "thanks-set";
	const owned: { dispose: () => void }[] = [];
	const keep = <T extends { dispose: () => void }>(thing: T): T => {
		owned.push(thing);
		return thing;
	};
	const presents: PresentMesh[] = [];

	const fog = new THREE.Fog(NIGHT, 16, 42);
	scene.fog = fog;

	const snow = keep(
		new THREE.MeshStandardMaterial({ color: SNOW, roughness: 0.95 })
	);
	const field = new THREE.Mesh(
		keep(new THREE.CircleGeometry(60, 64)),
		keep(
			new THREE.MeshStandardMaterial({
				alphaMap: keep(fieldFade(THREE)),
				color: SNOW,
				roughness: 0.95,
				transparent: true,
			})
		)
	);
	field.rotation.x = -Math.PI / 2;
	// Under the mercs' soft shadows, which are see-through too.
	field.renderOrder = -1;
	root.add(field);

	// Risers: one snowy step under each row behind the front one.
	const back = frame.rows.at(-1) ?? 0;
	for (const [r, z] of frame.rows.entries()) {
		if (r === 0) {
			continue;
		}
		const depth = Math.abs(back - z) + 1.2;
		const riser = new THREE.Mesh(
			keep(new THREE.BoxGeometry(frame.half * 2 + 0.8, frame.step, depth)),
			snow
		);
		riser.position.set(0, frame.step * (r - 0.5), z - depth / 2 + 0.6);
		root.add(riser);
	}

	// The string of bulbs over everyone, hung between the two pines.
	const lift = frame.top + 0.9;
	const wireAt = back - 0.9;
	const ends = [
		new THREE.Vector3(-frame.half - 1.4, lift + 0.6, wireAt),
		new THREE.Vector3(frame.half + 1.4, lift + 0.6, wireAt),
	] as const;
	const strand = droop(THREE, ends[0], ends[1], 0.9, 64);
	root.add(
		new THREE.Line(
			keep(new THREE.BufferGeometry().setFromPoints(strand)),
			keep(new THREE.LineBasicMaterial({ color: "#2b3a33" }))
		)
	);
	const bulbShape = keep(new THREE.SphereGeometry(0.07, 12, 10));
	const bulbs = strand
		.filter((_, i) => i % 3 === 1)
		.map((point, i) => {
			const material = keep(
				new THREE.MeshBasicMaterial({
					color: BULBS[i % BULBS.length],
					fog: false,
				})
			);
			const bulb = new THREE.Mesh(bulbShape, material);
			bulb.position.copy(point).add(new THREE.Vector3(0, -0.09, 0));
			root.add(bulb);
			return { base: material.color.clone(), material, phase: i * 1.7 };
		});

	// A big pine at each end of the bulbs with a gold star, and a dark wood
	// behind everyone that fades into the night.
	const pine = keep(
		new THREE.MeshStandardMaterial({ color: PINE, roughness: 0.9 })
	);
	const pineDark = keep(
		new THREE.MeshStandardMaterial({ color: PINE_DARK, roughness: 0.9 })
	);
	const star = keep(new THREE.MeshBasicMaterial({ color: GOLD, fog: false }));
	const tiers = [1.3, 1.02, 0.71].map((radius) =>
		keep(new THREE.ConeGeometry(radius, 1.7, 9))
	);
	const starShape = keep(new THREE.OctahedronGeometry(0.22));
	const plant = (x: number, z: number, tall: number, lit: boolean) => {
		const tree = new THREE.Group();
		for (const [tier, shape] of tiers.entries()) {
			const cone = new THREE.Mesh(
				shape,
				lit && tier % 2 === 0 ? pine : pineDark
			);
			cone.position.y = 1.2 + tier * 1.05;
			tree.add(cone);
		}
		if (lit) {
			const top = new THREE.Mesh(starShape, star);
			top.position.y = 4.4;
			tree.add(top);
		}
		tree.scale.setScalar(tall);
		tree.position.set(x, 0, z);
		root.add(tree);
	};
	plant(-frame.half - 1.6, wireAt - 0.3, lift / 4.4, true);
	plant(frame.half + 1.6, wireAt - 0.3, lift / 4.4, true);
	for (let i = 0; i < WOOD; i += 1) {
		// Spread by a fixed pattern, so the wood is the same every time.
		const across = ((i + 0.5) / WOOD) * 2 - 1;
		plant(
			across * (frame.half + 13),
			wireAt - 5 - ((i * 7) % 5) * 1.6,
			1.1 + ((i * 5) % 7) * 0.13,
			false
		);
	}

	// Presents in front of the front row.
	const front = (frame.rows[0] ?? 0) + 1.25;
	const spots = [-0.82, -0.5, -0.22, 0.24, 0.55, 0.86];
	for (const [i, share] of spots.entries()) {
		const present = buildPresent(kit, adventWrap(i * 3 + 1));
		present.apply(giftPose("idle", 0, true));
		present.group.scale.setScalar(PRESENT_SCALE * (i % 2 === 0 ? 1 : 0.8));
		present.group.position.set(
			share * (frame.half + 0.3),
			0,
			front + (i % 3) * 0.18
		);
		present.group.rotation.y = (i % 2 === 0 ? 1 : -1) * (0.25 + i * 0.07);
		root.add(present.group);
		presents.push(present);
	}

	// Falling snow over the whole set.
	const span = { x: frame.half + 7, y: frame.top + 5, z: 9 };
	const spots3 = new Float32Array(FLAKES * 3);
	const speeds = new Float32Array(FLAKES);
	for (let i = 0; i < FLAKES; i += 1) {
		spots3[i * 3] = (Math.random() * 2 - 1) * span.x;
		spots3[i * 3 + 1] = Math.random() * span.y;
		spots3[i * 3 + 2] = back - 4 + Math.random() * (span.z + 6);
		speeds[i] = 0.35 + Math.random() * 0.5;
	}
	const flakes = keep(new THREE.BufferGeometry());
	const where = new THREE.BufferAttribute(spots3, 3);
	flakes.setAttribute("position", where);
	const flakeMap = keep(flakeTexture(THREE));
	const fall = new THREE.Points(
		flakes,
		keep(
			new THREE.PointsMaterial({
				color: "#ffffff",
				depthWrite: false,
				map: flakeMap,
				opacity: 0.9,
				size: 0.09,
				sizeAttenuation: true,
				transparent: true,
			})
		)
	);
	root.add(fall);

	// Warm light from the bulbs and a cool moon behind.
	const warm = new THREE.PointLight(GOLD, 6, 14, 1.6);
	warm.position.set(0, lift, wireAt + 1.5);
	const moon = new THREE.DirectionalLight("#9cc4ff", 1.1);
	moon.position.set(-4, 6, back - 8);
	root.add(warm, moon);

	scene.add(root);

	return {
		dispose() {
			scene.remove(root);
			scene.fog = null;
			for (const present of presents) {
				present.dispose();
			}
			for (const thing of owned) {
				thing.dispose();
			}
		},
		haze(distance) {
			fog.near = distance;
			fog.far = distance + HAZE;
		},
		tick(dt, time, calm) {
			for (const bulb of bulbs) {
				const glow = calm ? 1 : 0.72 + 0.28 * Math.sin(time * 2.1 + bulb.phase);
				bulb.material.color.copy(bulb.base).multiplyScalar(glow);
			}
			if (calm) {
				return;
			}
			for (let i = 0; i < FLAKES; i += 1) {
				const y = where.getY(i) - speeds[i] * dt;
				where.setY(i, y < 0 ? span.y : y);
				where.setX(i, where.getX(i) + Math.sin(time * 0.6 + i) * 0.12 * dt);
			}
			where.needsUpdate = true;
		},
	};
}
