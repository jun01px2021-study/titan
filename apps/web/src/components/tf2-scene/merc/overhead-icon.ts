/**
 * An emote or the AFK sprite over a merc's head, as the game draws it over a
 * standing player of normal size with no title (titan/overhead.inc): an
 * env_sprite in render mode 1 that faces the camera, as a three.js sprite
 * does. Its size is in units, whatever the size of its texture.
 */

import { gameTextureSize } from "./moving-sprite";

/** titan/overhead.inc TITAN_OVERHEAD_*, in Hammer units. */
export const OVERHEAD_ICON = {
	/** Head top to the icon. */
	gap: 4,
	/** The icon's size (its texture's shorter side). */
	size: 32,
	/** The player's hull: the top of his head. */
	standHull: 82,
} as const;

/** The icon's middle, over the player's feet (Titan_OverheadIconHeight). */
export const overheadIconUp = (): number =>
	OVERHEAD_ICON.standHull + OVERHEAD_ICON.gap + OVERHEAD_ICON.size / 2;

/** The drawn width and height of a picture of `width` by `height` pixels. */
export function overheadIconSides(
	width: number,
	height: number
): [number, number] {
	const wide = gameTextureSize(width);
	const high = gameTextureSize(height);
	const short = Math.min(wide, high);
	if (short === 0) {
		return [0, 0];
	}
	const units = OVERHEAD_ICON.size / short;
	return [wide * units, high * units];
}
