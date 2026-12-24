import type { Material } from "three";

import { isMesh } from "./engine-materials";
import type { Effect } from "./fx-player";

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
