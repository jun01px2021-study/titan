// Where a mini hat (#1998) sits on a pet or a building in the 3D preview: the
// same sum as the game's stack (miniHatTower), for the model as it was loaded.
// Up is y and ahead is z, in metres, as the loaded models are.
import { MINI_HAT_SINK } from "@hype/contracts/mini-hats";

/** One game unit in metres, the size the model files are saved in. */
export const GAME_UNIT = 0.0254;

/** What a hat stands on, in game units. */
export interface HatStand {
	/** The top of the head or the gun, from the model's origin: x, y, z. */
	spot: readonly [number, number, number];
	/** How wide that top is: a hat is made to fit it. */
	width: number;
}

/** A loaded hat, measured upright around its own origin. */
export interface HatSize {
	/** The middle of its lower half, ahead of the origin. */
	ahead: number;
	/** Its lowest point. */
	base: number;
	height: number;
	/** The middle of its lower half, to the side of the origin. */
	side: number;
}

export interface HatPlace {
	/** Where the hat's origin goes. */
	position: [number, number, number];
	scale: number;
}

/** The hat over the middle of its stand, sunk into it a little. */
export function placeHat(
	{ ahead, base, height, side }: HatSize,
	fit: number,
	{ spot: [x, y, z], width }: HatStand
): HatPlace {
	const scale = width * fit;
	return {
		position: [
			x * GAME_UNIT - side * scale,
			y * GAME_UNIT - (MINI_HAT_SINK * height + base) * scale,
			z * GAME_UNIT - ahead * scale,
		],
		scale,
	};
}
