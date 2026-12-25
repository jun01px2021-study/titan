// How far a merc gets out over a whole clip: a taunt jumps, flips and throws
// arms up long after its first moment, and the camera has to know before
// (merc-frame.ts, reachFrame). Skinning every vertex at every moment would
// stall the page, so each bone gets the outermost points of the skin it
// carries once, and only those few follow the clip.

import type * as Three from "three";

import type { Vec3 } from "./camera";
import { PROP_MARK } from "./taunt-prop";
import { eachMesh, isSkinnedMesh } from "./tree";

/** Moments measured in a second of a clip. An arm at its highest hardly
 * moves, so what falls between two of them is a centimetre or two. */
const MOMENTS = 15;

/** The ways the skin on one bone is measured in: a cube's faces, edges and
 * corners, as the bone may turn any way. */
function boneWays(): Vec3[] {
	const sides = [-1, 0, 1];
	const ways: Vec3[] = [];
	for (const x of sides) {
		for (const y of sides) {
			for (const z of sides) {
				const length = Math.hypot(x, y, z);
				if (length > 0) {
					ways.push([x / length, y / length, z / length]);
				}
			}
		}
	}
	return ways;
}

/** How many ways around him the clip is measured in. */
const AROUND = 16;
/** How far the top and bottom edges of the picture lean toward the camera. */
const LEAN = 0.2;

/** The ways the whole clip is measured in: around him, straight out and as
 * the edges of the picture lie. */
function clipWays(): Vec3[] {
	const ways: Vec3[] = [];
	for (let turn = 0; turn < AROUND; turn += 1) {
		const angle = (turn / AROUND) * Math.PI * 2;
		const [x, z] = [Math.sin(angle), Math.cos(angle)];
		ways.push([x, 0, z]);
		ways.push([x * LEAN, 1, z * LEAN]);
		ways.push([x * LEAN, -1, z * LEAN]);
	}
	return ways;
}

/** Keeps the farthest of the points it is given, each way. */
function createFarthest(ways: readonly Vec3[]) {
	const far = ways.map(() => Number.NEGATIVE_INFINITY);
	const found: Vec3[] = [];
	return {
		add(x: number, y: number, z: number) {
			let point: Vec3 | null = null;
			for (let i = 0; i < far.length; i += 1) {
				const way = ways[i] as Vec3;
				const out = way[0] * x + way[1] * y + way[2] * z;
				if (out > (far[i] as number)) {
					point ??= [x, y, z];
					far[i] = out;
					found[i] = point;
				}
			}
		},
		/** Each once: one corner is often the farthest in many ways. */
		points: () => [...new Set(found)],
	};
}

type Farthest = ReturnType<typeof createFarthest>;

/** The bone that carries most of a vertex, and `at` (the vertex) moved into
 * that bone's own space. */
function toBone(
	mesh: Three.SkinnedMesh,
	vertex: number,
	at: Three.Vector3
): Three.Object3D {
	const bones = mesh.geometry.getAttribute("skinIndex");
	const weights = mesh.geometry.getAttribute("skinWeight");
	let most = 0;
	for (let slot = 1; slot < weights.itemSize; slot += 1) {
		if (
			weights.getComponent(vertex, slot) > weights.getComponent(vertex, most)
		) {
			most = slot;
		}
	}
	const index = bones.getComponent(vertex, most);
	const bone = mesh.skeleton.bones[index];
	const inverse = mesh.skeleton.boneInverses[index];
	if (!(bone && inverse)) {
		return mesh;
	}
	at.applyMatrix4(mesh.bindMatrix).applyMatrix4(inverse);
	return bone;
}

const isProp = (mesh: Three.Mesh) => Boolean(mesh.userData[PROP_MARK]);

/** The outermost points of everything shown, or of the meshes `wanted`, by
 * the bone (or the mesh without bones) that carries them, in its own space. */
export function outline(
	THREE: typeof Three,
	root: Three.Object3D,
	wanted: (mesh: Three.Mesh) => boolean = () => true
) {
	const found = new Map<Three.Object3D, Farthest>();
	const at = new THREE.Vector3();
	const ways = boneWays();
	eachMesh(root, (mesh) => {
		const vertices = mesh.geometry.getAttribute("position");
		if (!(mesh.visible && vertices && wanted(mesh))) {
			return;
		}
		for (let vertex = 0; vertex < vertices.count; vertex += 1) {
			at.fromBufferAttribute(vertices, vertex);
			const carrier = isSkinnedMesh(mesh) ? toBone(mesh, vertex, at) : mesh;
			let farthest = found.get(carrier);
			if (!farthest) {
				farthest = createFarthest(ways);
				found.set(carrier, farthest);
			}
			farthest.add(at.x, at.y, at.z);
		}
	});
	return [...found].map(([carrier, farthest]) => ({
		carrier,
		points: farthest.points().map((point) => new THREE.Vector3(...point)),
	}));
}

/** How far around him, and how high, a taunt's prop counts, in metres. The
 * largest (a car, a boat) stay within. */
const PROP_AROUND = 2.6;
const PROP_TOP = 3.6;

/** Whether a point of a prop is part of the scene: one under the floor or far
 * away is put there to hide it. */
const inScene = ({ x, y, z }: Three.Vector3): boolean =>
	y >= 0 && y <= PROP_TOP && Math.hypot(x, z) <= PROP_AROUND;

/** The moments of a clip to measure, in seconds, its two ends among them. */
export function clipMoments(duration: number): number[] {
	const steps = Math.max(1, Math.ceil(duration * MOMENTS));
	return Array.from({ length: steps + 1 }, (_, i) => (duration * i) / steps);
}

/**
 * The outermost points everything shown under `root` gets to at `moments`,
 * in the space of root's parent (none while he is measured). `show` puts
 * him in one moment; he is left in the last.
 */
export function clipReach(
	THREE: typeof Three,
	root: Three.Object3D,
	moments: readonly number[],
	show: (moment: number) => void
): readonly Vec3[] {
	const parts = [
		...outline(THREE, root, (mesh) => !isProp(mesh)).map((part) => ({
			...part,
			prop: false,
		})),
		...outline(THREE, root, isProp).map((part) => ({ ...part, prop: true })),
	];
	const farthest = createFarthest(clipWays());
	const at = new THREE.Vector3();
	for (const moment of moments) {
		show(moment);
		root.updateMatrixWorld(true);
		for (const { carrier, points, prop } of parts) {
			for (const point of points) {
				at.copy(point).applyMatrix4(carrier.matrixWorld);
				if (!prop || inScene(at)) {
					farthest.add(at.x, at.y, at.z);
				}
			}
		}
	}
	return farthest.points();
}
