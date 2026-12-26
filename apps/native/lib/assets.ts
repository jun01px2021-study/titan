import { itemImageUrl } from "@hype/contracts/items";

/**
 * Site-relative asset path → absolute URL on `origin` (the website). Absolute
 * http(s) URLs are kept; empty → null.
 */
export function resolveAssetUrl(
	path: string | null | undefined,
	origin: string
): string | null {
	if (!path) {
		return null;
	}
	if (path.startsWith("http://") || path.startsWith("https://")) {
		return path;
	}
	return new URL(path, origin).toString();
}

/** A picture and, when the site has one, its small copy. */
export interface LightSource {
	original: string;
	/** Null when there is no small copy; it may be missing for brand new art. */
	small: string | null;
}

// The website's rules, so both ask for the same cached files:
// packages/site/src/lib/avatar.ts and art-src.ts.

/** Steam's 184 px picture of a player; its 64 px copy is `_medium.jpg`. */
const STEAM_FULL_AVATAR =
	/^(https:\/\/avatars\.(?:akamai\.|cloudflare\.)?steamstatic\.com\/[0-9a-f]+)_full\.jpg$/i;
/** Drawn wider than this, the 64 px avatar looks soft. */
const SMALL_AVATAR_MAX = 32;

/** Drawn at up to this many points, item art uses a copy 256 px wide. */
const SMALL_ART_MAX = 160;
/** Ready-made copies: `items/x.png` → `items-256/x.webp`. GIFs have none. */
const ITEM_ART = /^\/assets\/images\/items\/([^?#]+)\.(?:png|jpe?g)$/i;
const PAINTED_ART = /^\/art\/items\/([\w-]+\.webp)$/;
/** Other legacy art, resized by the site (`/img/<version>/<width>/...`). */
const LEGACY_ART =
	/^\/assets\/(images\/(?!items\/)[^?#]+\.(?:png|jpe?g|gif))$/i;

/** The 256 px copy of item art at site path `path`, or null. */
function smallArt(path: string): string | null {
	const item = ITEM_ART.exec(path);
	if (item) {
		return `/assets/images/items-256/${item[1]}.webp`;
	}
	const painted = PAINTED_ART.exec(path);
	if (painted) {
		return `/art/items-256/${painted[1]}`;
	}
	const legacy = LEGACY_ART.exec(path);
	return legacy ? `/img/v1/256/${legacy[1]}.webp` : null;
}

/** A player's picture drawn `size` points wide. */
export function avatarSource(
	uri: string | null | undefined,
	size: number,
	origin: string
): LightSource | null {
	const original = resolveAssetUrl(uri, origin);
	if (!original) {
		return null;
	}
	const small =
		size <= SMALL_AVATAR_MAX && STEAM_FULL_AVATAR.test(original)
			? original.replace(STEAM_FULL_AVATAR, "$1_medium.jpg")
			: null;
	return { original, small };
}

/** Item art drawn `size` points wide. */
export function itemSource(
	image: string | null | undefined,
	size: number,
	origin: string
): LightSource | null {
	const original = itemThumbUrl(image, origin);
	if (!original) {
		return null;
	}
	const small = size <= SMALL_ART_MAX ? smallArt(itemImageUrl(image)) : null;
	return { original, small: resolveAssetUrl(small, origin) };
}

/**
 * Item image → absolute URL. APIs return either the stored legacy path
 * (`images/items/x.png`, market) or the resolved `/assets/…` URL (inventory);
 * `itemImageUrl` maps both onto `/assets/…` like the web app does, and an item
 * without a picture onto the default one.
 */
export function itemThumbUrl(
	image: string | null | undefined,
	origin: string
): string | null {
	return resolveAssetUrl(itemImageUrl(image), origin);
}
