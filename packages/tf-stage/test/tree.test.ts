import { expect, test } from "bun:test";

import { forgetLastRay } from "../src/tree";

const THREE = await import("three");

test("three lets go of the last instanced mesh a ray met (#1819)", () => {
	const material = new THREE.MeshBasicMaterial();
	const copies = new THREE.InstancedMesh(new THREE.BoxGeometry(), material, 1);
	copies.setMatrixAt(0, new THREE.Matrix4());
	const ray = new THREE.Raycaster(
		new THREE.Vector3(0, 0, 5),
		new THREE.Vector3(0, 0, -1)
	);

	// The mesh three casts at in place of each copy is the one it keeps.
	const kept: InstanceType<typeof THREE.Mesh>[] = [];
	const cast = THREE.Mesh.prototype.raycast;
	THREE.Mesh.prototype.raycast = function raycast(...args) {
		kept.push(this);
		cast.apply(this, args);
	};
	try {
		expect(ray.intersectObject(copies)).not.toHaveLength(0);
	} finally {
		THREE.Mesh.prototype.raycast = cast;
	}
	expect(kept[0]?.material).toBe(material);

	forgetLastRay(THREE);
	expect(kept[0]?.material).not.toBe(material);
	expect(kept[0]?.geometry).not.toBe(copies.geometry);
});
