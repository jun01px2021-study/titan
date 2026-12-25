/**
 * Smissmas Sleigh Run in 3D: the giant tree the last dash goes to.
 */
import { TREE_Z } from "@hype/contracts/sleigh-engine";
import type * as Three from "three";

import {
	createCrowd,
	type ShapeStock,
} from "../farm/defence/defence-3d-shapes";
import type { Cards } from "./sleigh-3d-cards";
import { BIG_TREE, GROUND, TREE } from "./sleigh-3d-spec";

/** How far ahead its lights show, metres. */
const TREE_SEEN = 250;

/** The tree at the end: TF2's own, with lights that take turns. */
export async function createTree(
	THREE: typeof Three,
	parent: Three.Object3D,
	stock: ShapeStock,
	glow: Cards
) {
	const { height, ahead } = TREE;
	const shape = await stock.pieces([
		{ at: [0, GROUND, -(TREE_Z + ahead)], height, model: BIG_TREE },
	]);
	const crowd = createCrowd(THREE, parent, shape.parts, 1, false);
	crowd.start();
	crowd.add(new THREE.Matrix4());
	crowd.end();
	const tints = [0xff_4a_3a, 0xff_c8_40, 0x4a_e0_70, 0x4a_a8_ff, 0xff_7a_e0];
	const bulbs = Array.from({ length: 90 }, (_, i) => {
		const k = (i + 0.5) / 90;
		const round = i * 2.4;
		const wide = (1 - k) * height * 0.235 + 0.2;
		return {
			tint: tints[i % tints.length] as number,
			x: Math.cos(round) * wide,
			y: GROUND + height * (0.16 + k * 0.76),
			z: TREE_Z + ahead - Math.abs(Math.sin(round)) * wide - 0.4,
		};
	});
	return {
		dispose: crowd.dispose,
		step(z: number, elapsed: number, bright: number) {
			if (TREE_Z - z > TREE_SEEN) {
				return;
			}
			for (const [i, { tint, x, y, z: deep }] of bulbs.entries()) {
				const on = Math.sin(elapsed * 3 + i * 1.7) * 0.4 + 0.75;
				glow.add(x, y, deep, 1.9, 1.9, tint, on * bright);
			}
			const top = GROUND + height * 0.96;
			const size = 9 + Math.sin(elapsed * 2.4) * 1.6;
			glow.add(
				0,
				top,
				TREE_Z + ahead - 1,
				size * bright,
				size * bright,
				0xff_dc_7a,
				0.9
			);
		},
	};
}
