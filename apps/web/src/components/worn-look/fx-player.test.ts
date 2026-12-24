import { describe, expect, test } from "bun:test";
import {
	type BufferGeometry,
	type Mesh,
	Object3D,
	Scene,
	Texture,
} from "three";

import { Effect, type EffectOptions } from "./fx-player";

/** One game unit in metres (fx-shared.js). */
const UNIT = 0.0254;

/** One sprite, 5 units large, 10 units in front of the head. */
const ONE_SPRITE = {
	materials: { spark: { additive: false } },
	systems: [
		{
			children: [],
			constraints: [],
			emitters: [],
			forces: [],
			initial: 1,
			initializers: [
				{
					fn: "Position Within Box Random",
					max: [10, 0, 0],
					min: [10, 0, 0],
				},
			],
			material: "spark",
			operators: [],
			radius: 5,
			renderers: [{ fn: "render_animated_sprites" }],
		},
	],
};

/** Where its sprite is drawn in front of a head at the origin, and how
 * large, in metres. */
function drawn(options?: EffectOptions) {
	const scene = new Scene();
	const effect = new Effect(
		ONE_SPRITE,
		{ spark: new Texture() },
		scene,
		new Object3D(),
		options
	);
	effect.update(1 / 30);
	expect(effect.particles).toBe(1);
	const { geometry } = effect.group.children[0] as Mesh<BufferGeometry>;
	return {
		away: geometry.getAttribute("iPos").getZ(0),
		size: geometry.getAttribute("iMisc").getX(0),
	};
}

describe("the unusual effect player", () => {
	test("draws at the game's own size", () => {
		const { away, size } = drawn();
		expect(away).toBeCloseTo(10 * UNIT, 5);
		expect(size).toBeCloseTo(5 * UNIT, 5);
	});

	test("shrinks the whole effect with the figure it plays on", () => {
		const { away, size } = drawn({ scale: 0.5 });
		expect(away).toBeCloseTo(5 * UNIT, 5);
		expect(size).toBeCloseTo(2.5 * UNIT, 5);
	});
});
