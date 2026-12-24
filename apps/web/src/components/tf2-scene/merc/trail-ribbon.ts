/**
 * The sprite trail drawn in three.js the way Source's CBeamSegDraw draws an
 * env_spritetrail: one strip through the points, oldest first and the head
 * last, each point a pair of vertices across the strip, turned to face the
 * camera. Across the strip the sprite runs u 0 to 1; along it v is each
 * point's own (0 for the Titan+ trail, see trail.ts). Each vertex is the
 * trail's colour at the point's alpha, and the texture is tinted by it and
 * alpha blended (render mode 1) or added on top (render mode 5, an item
 * trail).
 */

import type * as Three from "three";

import {
	alphaAt,
	hammerToMetres,
	lifeLeft,
	nextV,
	PLUS_TRAIL,
	TRAIL,
	type TrailPoint,
	type TrailSpec,
	widthAt,
} from "./trail";

/** Every point Source keeps, and the head. */
const MOST = TRAIL.maxPoints + 1;

type Vec3 = readonly [number, number, number];

export interface TrailRibbon {
	dispose: () => void;
	mesh: Three.Mesh;
	/** The sprite, the colour (0 to 255 channels) and how the trail is set
	 * up; a null sprite hides it. */
	setLook: (
		texture: Three.Texture | null,
		rgb: readonly [number, number, number],
		spec?: TrailSpec
	) => void;
	/** Another colour on the same trail (a gradient paint). */
	setTint: (rgb: readonly [number, number, number]) => void;
	/** Lays the strip through `points` and the head at `now`, facing `eye`. */
	update: (
		points: readonly TrailPoint[],
		head: Vec3,
		now: number,
		eye: Three.Vector3
	) => void;
}

export function createTrailRibbon(THREE: typeof Three): TrailRibbon {
	const positions = new Float32Array(MOST * 2 * 3);
	const colors = new Float32Array(MOST * 2 * 4);
	const uvs = new Float32Array(MOST * 2 * 2);
	for (let i = 0; i < MOST; i += 1) {
		// u 0 on one side, 1 on the other; v is set per point.
		uvs[i * 4 + 2] = 1;
	}
	const index: number[] = [];
	for (let i = 0; i < MOST - 1; i += 1) {
		const a = i * 2;
		index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
	}
	const geometry = new THREE.BufferGeometry();
	const position = new THREE.BufferAttribute(positions, 3);
	const color = new THREE.BufferAttribute(colors, 4);
	const uv = new THREE.BufferAttribute(uvs, 2);
	position.setUsage(THREE.DynamicDrawUsage);
	color.setUsage(THREE.DynamicDrawUsage);
	uv.setUsage(THREE.DynamicDrawUsage);
	geometry.setAttribute("position", position);
	geometry.setAttribute("color", color);
	geometry.setAttribute("uv", uv);
	geometry.setIndex(index);
	geometry.setDrawRange(0, 0);
	const material = new THREE.MeshBasicMaterial({
		depthWrite: false,
		side: THREE.DoubleSide,
		toneMapped: false,
		transparent: true,
		vertexColors: true,
	});
	const mesh = new THREE.Mesh(geometry, material);
	mesh.frustumCulled = false;
	mesh.renderOrder = 10;
	mesh.visible = false;

	const at = new THREE.Vector3();
	const before = new THREE.Vector3();
	const after = new THREE.Vector3();
	const along = new THREE.Vector3();
	const view = new THREE.Vector3();
	const side = new THREE.Vector3();
	const head: TrailPoint = { dieTime: 0, v: 0, x: 0, y: 0, z: 0 };
	let spec: TrailSpec = PLUS_TRAIL;

	function pointAt(
		points: readonly TrailPoint[],
		i: number,
		out: Three.Vector3
	) {
		const point = i < points.length ? (points[i] as TrailPoint) : head;
		return out.set(point.x, point.y, point.z);
	}

	function update(
		points: readonly TrailPoint[],
		tip: Vec3,
		now: number,
		eye: Three.Vector3
	) {
		// The head is always at the trail's current place, at full life.
		head.x = tip[0];
		head.y = tip[1];
		head.z = tip[2];
		head.dieTime = now + spec.lifetime;
		const kept = points.slice(-(MOST - 1));
		head.v = nextV(kept.at(-1), tip, spec.textureRes);
		const count = kept.length + 1;
		if (count < 2) {
			geometry.setDrawRange(0, 0);
			return;
		}
		for (let i = 0; i < count; i += 1) {
			pointAt(kept, i, at);
			pointAt(kept, Math.max(0, i - 1), before);
			pointAt(kept, Math.min(count - 1, i + 1), after);
			along.subVectors(after, before);
			view.subVectors(eye, at);
			side.crossVectors(along, view);
			if (side.lengthSq() < 1e-12) {
				side.set(0, 1, 0);
			}
			const point = i < kept.length ? (kept[i] as TrailPoint) : head;
			const life = lifeLeft(point.dieTime, now, spec.lifetime);
			side.setLength(hammerToMetres(widthAt(life)) / 2);
			const p = i * 6;
			positions[p] = at.x + side.x;
			positions[p + 1] = at.y + side.y;
			positions[p + 2] = at.z + side.z;
			positions[p + 3] = at.x - side.x;
			positions[p + 4] = at.y - side.y;
			positions[p + 5] = at.z - side.z;
			uvs[i * 4 + 1] = point.v;
			uvs[i * 4 + 3] = point.v;
			const alpha = alphaAt(life);
			const c = i * 8;
			colors.fill(1, c, c + 8);
			colors[c + 3] = alpha;
			colors[c + 7] = alpha;
		}
		position.needsUpdate = true;
		color.needsUpdate = true;
		uv.needsUpdate = true;
		geometry.setDrawRange(0, (count - 1) * 6);
	}

	function setTint(rgb: readonly [number, number, number]) {
		material.color.setRGB(
			rgb[0] / 255,
			rgb[1] / 255,
			rgb[2] / 255,
			THREE.SRGBColorSpace
		);
	}

	return {
		dispose() {
			geometry.dispose();
			material.dispose();
		},
		mesh,
		setLook(texture, rgb, next = PLUS_TRAIL) {
			spec = next;
			mesh.visible = texture !== null;
			material.map = texture;
			material.blending = next.additive
				? THREE.AdditiveBlending
				: THREE.NormalBlending;
			setTint(rgb);
			material.needsUpdate = true;
		},
		setTint,
		update,
	};
}
