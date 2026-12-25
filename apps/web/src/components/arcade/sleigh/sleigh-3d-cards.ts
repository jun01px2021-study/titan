/**
 * Smissmas Sleigh Run in 3D: a stock of flat pictures (glows, signs, rings)
 * that are drawn in one go.
 */
import type * as Three from "three";

import { createCrowd } from "../farm/defence/defence-3d-shapes";

/** Flat pictures that all face the way the player comes from. */
export function createCards(
	THREE: typeof Three,
	parent: Three.Object3D,
	map: Three.Texture,
	{ flat = false, glows = true, most = 40, order = 4, top = false }
) {
	const geometry = new THREE.PlaneGeometry(1, 1);
	if (flat) {
		geometry.rotateX(-Math.PI / 2);
	}
	const material = new THREE.MeshBasicMaterial({
		blending: glows ? THREE.AdditiveBlending : THREE.NormalBlending,
		depthTest: !top,
		depthWrite: false,
		fog: false,
		map,
		side: THREE.DoubleSide,
		toneMapped: false,
		transparent: true,
	});
	const crowd = createCrowd(
		THREE,
		parent,
		[{ geometry, material }],
		most,
		false
	);
	for (const child of parent.children.slice(-1)) {
		child.renderOrder = order;
	}
	const at = new THREE.Matrix4();
	const colour = new THREE.Color();
	return {
		add(
			x: number,
			y: number,
			z: number,
			wide: number,
			tall: number,
			tint: number,
			light = 1
		) {
			at.makeScale(wide, flat ? 1 : tall, flat ? tall : 1).setPosition(
				x,
				y,
				-z
			);
			crowd.add(at, colour.setHex(tint).multiplyScalar(light));
		},
		dispose() {
			crowd.dispose();
			geometry.dispose();
			material.dispose();
			map.dispose();
		},
		end: crowd.end,
		start: crowd.start,
	};
}
export type Cards = ReturnType<typeof createCards>;
