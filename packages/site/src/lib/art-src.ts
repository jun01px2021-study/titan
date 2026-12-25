import { siteArt } from "@/lib/platform";

/**
 * Resized legacy art. The item and skin pictures under /assets/images are the
 * legacy site's PNG and GIF files, up to 512px and some over 300 KB each, but
 * a shop tile draws them at about 200px. /img (app/img/[...path]) serves each
 * one resized to a fixed width as WebP, cached for a year: the URL names the
 * width and ART_VERSION (the encoder settings: bump it when they change).
 * Legacy uploads on media.titan.tf (/legacy/..., battle pass banners) go the
 * same way under /img/<v>/<w>/media/legacy/..., and so do the site's own large
 * pictures that small places draw (SITE_ART).
 */
export const ART_VERSION = "v1";

/** The widths /img makes (item art is 512px or smaller, banners wider). */
export const ART_WIDTHS = [64, 128, 192, 256, 384, 512, 768, 1024] as const;
/** The widest item art. */
const ITEM_MAX = 512;

export type ArtWidth = (typeof ART_WIDTHS)[number];

const ART_ROOT = "/assets/";
const ART_PREFIX = `${ART_ROOT}images/`;
/** Legacy uploads (the old site's Discord media), served by media.titan.tf. */
export const MEDIA_ORIGIN = "https://media.titan.tf";
const MEDIA_PREFIX = `${MEDIA_ORIGIN}/legacy/`;
/** The source types /img converts (SVG and WebP are already small). */
export const ART_SOURCE = /\.(?:png|jpe?g|gif)$/i;
/**
 * Map pictures (#1819): WebP already, but 2560px wide, so each one held 14 MB
 * of memory in a tile of 200px.
 */
const MAPS_PREFIX = `${MEDIA_ORIGIN}/maps/`;
const MAP_SOURCE = /\.(?:png|jpe?g|webp)$/i;
/** Few widths, so the box makes few copies of each picture. */
const MAP_WIDTHS = [128, 256, 512, 1024] as const satisfies readonly ArtWidth[];
/**
 * A player's screenshot staff made the map's thumbnail (#426). The gallery
 * keeps WebP copies 480, 960 and 1600px wide, so /img makes none.
 */
const MAP_GALLERY =
	/^(https:\/\/media\.titan\.tf\/gallery\/maps\/)1600(\/[0-9a-f]{12}\.webp)$/;
/**
 * Pictures of apps/web/public that are drawn far smaller than they are
 * (#1459): the trading cards (512px PNG of 110 to 190 KB, stored with their
 * whole address) and the seven legends' stills (1000px tall).
 */
const SITE_ART =
	/^(?:https:\/\/titan\.tf)?\/((?:art\/cards\/series\d+\/[\w-]+\.png|legends\/seven\/[\w-]+\.webp))$/;
/** Are these the parts of a picture from apps/web/public (SITE_ART)? */
export const isSiteArt = (path: readonly string[]): boolean =>
	SITE_ART.test(`/${path.join("/")}`);
const QUERY_OR_HASH = /[?#]/;
/** Empty parts, dot parts (`.`, `..`, hidden files) and parts with a slash or NUL. */
const BAD_PART = /^$|^\.|[/\\\0]/;

/**
 * The /img path of `url` when /img can resize it: `images/...png` for art
 * under /assets, `media/legacy/...png` for legacy uploads on media.titan.tf,
 * `art/cards/...png` for the site's own pictures.
 */
export function artPath(url: string | null | undefined): string | null {
	const own = url ? SITE_ART.exec(url)?.[1] : undefined;
	if (own) {
		return own;
	}
	if (!url || QUERY_OR_HASH.test(url) || !ART_SOURCE.test(url)) {
		return null;
	}
	if (url.startsWith(ART_PREFIX)) {
		return url.slice(ART_ROOT.length);
	}
	if (url.startsWith(MEDIA_PREFIX)) {
		return `media/${url.slice(MEDIA_ORIGIN.length + 1)}`;
	}
	return null;
}

/** `url` resized to `width` as WebP, or null when it is not resizable art. */
export function artSrc(
	url: string | null | undefined,
	width: ArtWidth
): string | null {
	const path = artPath(url);
	return path ? `/img/${ART_VERSION}/${width}/${path}.webp` : null;
}

/** A map's picture `width` wide; pictures from other places as they are. */
export function mapSrc(
	url: string,
	width: (typeof MAP_WIDTHS)[number]
): string {
	if (MAP_GALLERY.test(url)) {
		return url.replace(MAP_GALLERY, `$1${width <= 480 ? 480 : 960}$2`);
	}
	if (
		QUERY_OR_HASH.test(url) ||
		!(url.startsWith(MAPS_PREFIX) && MAP_SOURCE.test(url))
	) {
		return url;
	}
	return `/img/${ART_VERSION}/${width}/media/${url.slice(MEDIA_ORIGIN.length + 1)}.webp`;
}

/**
 * What an <img> needs to draw a map's picture at about `px` CSS pixels. It
 * has a `srcSet`, so it goes in a <Settled> (components/site/settled.tsx).
 */
export function mapSources(
	url: string,
	px: number
): { src: string; srcSet?: string } {
	const at = (want: number) =>
		mapSrc(url, MAP_WIDTHS.find((w) => w >= want) ?? 1024);
	const src = at(px);
	return src === url
		? { src: siteArt(src) }
		: {
				src: siteArt(src),
				srcSet: `${siteArt(src)} 1x, ${siteArt(at(px * 2))} 2x`,
			};
}

/**
 * Item art is also pre-built as 256px WebP under /assets/images/items-256
 * (Infra, 13 Dec 2026: same path, .webp for .png/.jpg/.jpeg, cached a year at
 * the edge), so the box never resizes item art. GIFs keep their original.
 * New art needs the set rebuilt; until then ItemImg falls back to the original.
 */
const ITEMS_PREFIX = `${ART_PREFIX}items/`;
const THUMB_PREFIX = `${ART_PREFIX}items-256/`;
const THUMB_SOURCE = /\.(?:png|jpe?g)$/i;
/**
 * The painted shop pictures (public/art/items, 512px WebP of 25-95 KB) have
 * 256px copies of 9-29 KB in public/art/items-256 for tiles (titan#475).
 * scripts/item-art writes both; art-thumbs.test.ts fails when a picture has
 * no copy, so one added by hand needs its copy too.
 */
const PAINTED_PREFIX = "/art/items/";
export const PAINTED_THUMB_PREFIX = "/art/items-256/";
const PAINTED_SOURCE = /^[\w-]+\.webp$/;
/** Drawn at up to this many CSS pixels, item art uses the 256px thumb. */
export const THUMB_MAX_CSS = 160;

/** The pre-built 256px WebP of item art at `url`, or null when there is none. */
export function itemThumbSrc(url: string | null | undefined): string | null {
	if (!url || QUERY_OR_HASH.test(url)) {
		return null;
	}
	if (url.startsWith(PAINTED_PREFIX)) {
		const file = url.slice(PAINTED_PREFIX.length);
		return PAINTED_SOURCE.test(file) ? `${PAINTED_THUMB_PREFIX}${file}` : null;
	}
	if (!(url.startsWith(ITEMS_PREFIX) && THUMB_SOURCE.test(url))) {
		return null;
	}
	return `${THUMB_PREFIX}${url.slice(ITEMS_PREFIX.length).replace(THUMB_SOURCE, ".webp")}`;
}

/** The smallest width that covers `px` device pixels (`max` at most). */
export function artWidthFor(px: number, max: ArtWidth = ITEM_MAX): ArtWidth {
	return ART_WIDTHS.find((w) => w >= px && w <= max) ?? max;
}

/** The conditions of a `sizes` ("(min-width: 640px)"), and its fixed lengths. */
const SIZES_WHEN = /\([^)]*\)/g;
const SIZES_LENGTH = /([\d.]+)(px|rem)/g;
/** For a `sizes` that names only shares of the screen. */
const TILE_PX = 256;
/** Screens have one to three pixels per CSS pixel; this looks sharp on them. */
const SHARP = 1.5;

/** The widest fixed length `sizes` names, in CSS pixels. */
export function widestOf(sizes: string): number {
	const lengths = [...sizes.replace(SIZES_WHEN, "").matchAll(SIZES_LENGTH)].map(
		([, n, unit]) => Number(n) * (unit === "rem" ? 16 : 1)
	);
	return lengths.length > 0 ? Math.max(...lengths) : TILE_PX;
}

/**
 * The `src` for drawing `url` at `size` CSS pixels, or as wide as `sizes`
 * says. Without `sizes` it allows twice `size`: `size` was only ever the
 * <img> width and height, and many tiles stretch the art past it. Null when
 * `url` is not resizable art. Item art uses its pre-built thumb instead
 * (itemThumbSrc).
 *
 * One picture for every screen and no `srcSet`: pages have dozens of these,
 * and Chrome never lets go of an <img> that took its picture from a `srcSet`
 * when React made it and then did not put it on the page (#1819).
 */
export function artSources(
	url: string | null | undefined,
	size: number,
	sizes?: string
): { src: string } | null {
	const thumb = itemThumbSrc(url);
	if (thumb) {
		// Tiles get the thumb; bigger views (dialogs, item pages) the original.
		return sizes || size <= THUMB_MAX_CSS ? { src: thumb } : null;
	}
	const path = artPath(url);
	if (!path) {
		return null;
	}
	const px = sizes ? widestOf(sizes) * SHARP : size * 2;
	return { src: `/img/${ART_VERSION}/${artWidthFor(px)}/${path}.webp` };
}

export interface ArtRequest {
	/** Path under the asset root, e.g. images/items/hats/foo.png. */
	path: string[];
	width: ArtWidth;
}

/**
 * The art an /img path names (`v1/<width>/images/.../<file>.png.webp`,
 * `v1/<width>/media/legacy/...`, `v1/<width>/media/maps/...` or a picture of
 * the site's own), or null when it is not one: other versions and widths,
 * other folders, other types, and empty, dot or slash parts all refuse.
 */
export function parseArtPath(parts: readonly string[]): ArtRequest | null {
	const [version, w, ...path] = parts;
	const width = ART_WIDTHS.find((x) => String(x) === w);
	const last = path.at(-1);
	const maps = path[0] === "media" && path[1] === "maps";
	const legacy = path[0] === "media" && path[1] === "legacy";
	if (
		version !== ART_VERSION ||
		!width ||
		path.length < (path[0] === "media" ? 3 : 2) ||
		!last?.endsWith(".webp") ||
		path.some((p) => BAD_PART.test(p))
	) {
		return null;
	}
	const file = last.slice(0, -".webp".length);
	const source = [...path.slice(0, -1), file];
	if (isSiteArt(source)) {
		return { path: source, width };
	}
	if (!(path[0] === "images" || legacy || maps)) {
		return null;
	}
	if (!(maps ? MAP_SOURCE : ART_SOURCE).test(file) || BAD_PART.test(file)) {
		return null;
	}
	return { path: source, width };
}

export const encodePath = (path: readonly string[]) =>
	path.map(encodeURIComponent).join("/");

/** The original's URL (the fallback when resizing fails). */
export function originalUrl(path: readonly string[]): string {
	if (path[0] === "media") {
		return `${MEDIA_ORIGIN}/${encodePath(path.slice(1))}`;
	}
	return isSiteArt(path)
		? `/${encodePath(path)}`
		: `/assets/${encodePath(path)}`;
}
