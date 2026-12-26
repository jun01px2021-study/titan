import { mapSrc } from "@hype/site/lib/art-src";
import { siteArt } from "@hype/site/lib/platform";

/** A tile of a list, sharp on a screen with two or three pixels per pixel. */
export const TILE_COVER = 256;
/** A card as wide as its column. */
export const CARD_COVER = 1024;

/**
 * A map's picture for the place it is drawn in (#2483): the originals are up
 * to 2560 pixels wide, so a list of small tiles took megabytes. The website
 * makes the copies; a picture from another place comes as it is.
 */
export const mapCoverArt = (
	cover: string,
	width: typeof CARD_COVER | typeof TILE_COVER
): string => siteArt(mapSrc(cover, width));
