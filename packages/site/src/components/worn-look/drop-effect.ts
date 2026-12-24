import type { Material, Mesh, Object3D } from "three";

import type { Effect } from "./fx-player";

const isMesh = (node: Object3D): node is Mesh => (node as Mesh).isMesh === true;

/** Takes an effect off the scene and gives its GPU side back. */
export function dropEffect(effect: Effect): void {
	effect.group.removeFromParent();
	effect.group.traverse((node) => {
		if (isMesh(node)) {
			node.geometry.dispose();
			(node.material as Material).dispose();
		}
	});
	for (const texture of Object.values(effect.textures)) {
		texture.dispose();
	}
}
