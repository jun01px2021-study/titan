/**
 * Farm defence in 3D: makes room for the field on Harvest. The map's small
 * things on it go, and the hill in front of it is lowered. Field space, in
 * metres (defence-3d-view.ts).
 */
import type * as Three from "three";

import type { Vec } from "./defence-3d-view";

/** The map's own rocks, grass and barrels in this box (field space) make way. */
const DEFENCE_CLEAR = {
	least: [-4.8, -0.6, -0.3] as Vec,
	most: [12.6, 1.4, 8.4] as Vec,
} as const;

/** The map's hill in front of the last lane, field space ([x, z]): from where
 * to where it moves `away` from the field and `keeps` this much of its height,
 * and over how many metres that dies out. */
const DEFENCE_HILL = {
	away: 0.8,
	keeps: 0.4,
	least: [-6, 7.2],
	most: [16, 14],
	slope: /dirt/i,
	soft: 3,
	surfaces: /ground/i,
} as const;

/** Things of the map wider than this are not cleared away: walls, ground. */
const SMALL = 3.2;

/** Takes the map's small things off the field: rocks, grass, barrels. */
function clearField(
	THREE: typeof Three,
	map: Three.Object3D,
	field: Three.Object3D
) {
	const box = new THREE.Box3(
		new THREE.Vector3(...DEFENCE_CLEAR.least),
		new THREE.Vector3(...DEFENCE_CLEAR.most)
	);
	const matrix = new THREE.Matrix4();
	const spot = new THREE.Vector3();
	const none = new THREE.Matrix4().makeScale(0, 0, 0);
	const size = new THREE.Vector3();
	const bounds = new THREE.Box3();
	map.updateMatrixWorld(true);
	const inField = (world: Three.Vector3) =>
		box.containsPoint(field.worldToLocal(world));
	map.traverse((node) => {
		const mesh = node as Three.Mesh & Partial<Three.InstancedMesh>;
		if ((node as Partial<Three.Mesh>).isMesh !== true) {
			return;
		}
		if (mesh.isInstancedMesh && mesh.instanceMatrix) {
			const many = mesh as unknown as Three.InstancedMesh;
			for (let i = 0; i < many.count; i += 1) {
				many.getMatrixAt(i, matrix);
				spot.setFromMatrixPosition(matrix).applyMatrix4(many.matrixWorld);
				if (inField(spot)) {
					many.setMatrixAt(i, none);
					many.instanceMatrix.needsUpdate = true;
				}
			}
			return;
		}
		bounds.setFromObject(mesh);
		bounds.getSize(size);
		if (Math.max(size.x, size.z) < SMALL && inField(bounds.getCenter(spot))) {
			mesh.visible = false;
		}
	});
}

/** 0 up to `from`, 1 from `to` on. */
const ramp = (value: number, from: number, to: number) =>
	Math.min(1, Math.max(0, (value - from) / (to - from)));

/** One surface of the map's hill. */
interface Hill {
	fromWorld: Three.Matrix4;
	geometry: Three.BufferGeometry;
	/** Its steep side, which goes along whole, also below the ground. */
	slope: boolean;
	toWorld: Three.Matrix4;
}

/** Moves a point of the hill (field space) down and away from the field. */
function lower(point: Three.Vector3) {
	const { away, keeps, least, most, soft } = DEFENCE_HILL;
	const by =
		ramp(point.x, least[0] - soft, least[0]) *
		ramp(point.x, most[0] + soft, most[0]) *
		ramp(point.z, most[1] + soft, most[1]);
	point.z += away * by;
	if (point.y > 0) {
		point.y *= 1 - (1 - keeps) * by;
	}
}

/** Harvest's hill between the camera and the last lane goes lower and farther
 * from the field, so it hides none of its tiles. Once per loaded map. */
function lowerHill(
	THREE: typeof Three,
	map: Three.Object3D,
	field: Three.Object3D
) {
	const spot = new THREE.Vector3();
	const lowerMesh = ({ fromWorld, geometry, slope, toWorld }: Hill) => {
		const position = geometry.getAttribute("position");
		for (let i = 0; i < position.count; i += 1) {
			spot.fromBufferAttribute(position, i).applyMatrix4(toWorld);
			field.worldToLocal(spot);
			// The level ground runs on under the hill and stays.
			if (spot.z > DEFENCE_HILL.least[1] && (slope || spot.y > 0.02)) {
				lower(spot);
				field.localToWorld(spot).applyMatrix4(fromWorld);
				position.setXYZ(i, spot.x, spot.y, spot.z);
			}
		}
		position.needsUpdate = true;
		geometry.computeBoundingBox();
		geometry.computeBoundingSphere();
	};
	map.updateMatrixWorld(true);
	map.traverse((node) => {
		if ((node as Partial<Three.Mesh>).isMesh !== true) {
			return;
		}
		const { geometry, material, matrixWorld } = node as Three.Mesh;
		const name = [material].flat()[0]?.name ?? "";
		if (DEFENCE_HILL.surfaces.test(name) && !geometry.userData.lowered) {
			geometry.userData.lowered = true;
			lowerMesh({
				fromWorld: matrixWorld.clone().invert(),
				geometry,
				slope: DEFENCE_HILL.slope.test(name),
				toWorld: matrixWorld,
			});
		}
	});
}

/** Makes the map ready for the field that stands on it, again after every
 * change of the map. */
export function makeRoom(
	THREE: typeof Three,
	map: Three.Object3D,
	field: Three.Object3D
) {
	clearField(THREE, map, field);
	lowerHill(THREE, map, field);
}
