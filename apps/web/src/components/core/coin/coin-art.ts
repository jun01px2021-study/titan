import type { Coin3DCurrency } from "./coin-3d";

/** The stills made from the 3D models (`stillFor` in coin-3d.tsx). */
const COIN_ART =
	/^\/art\/currency\/(credits|gems|luckycoins|tickets)(?:-96)?\.webp$/;

/**
 * The 3D coin behind an item's picture, or null when the picture has none
 * (XP, Battle Pass XP, a coin of an old event). Kept out of coin-3d.tsx, so
 * asking does not load the coin.
 */
export const coin3dOf = (
	src: string | null | undefined
): Coin3DCurrency | null =>
	(COIN_ART.exec(src ?? "")?.[1] as Coin3DCurrency | undefined) ?? null;
