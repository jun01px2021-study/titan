// Pictures the launcher shares with the website, bundled from apps/web/public
// at build time, so there is no second copy in the repo: the country flags of
// the chat's server avatars, the class silhouettes drawn for players with
// no avatar (both lists come from @hype/ui, as the website reads them),
// the coin art of the balances and the stat icons of the player card.
import { classAvatar } from "@hype/ui/lib/class-avatar";
import { flagFile } from "@hype/ui/lib/flags";
import type { CSSProperties } from "react";

// Files of their own (#1459): as small as they are, the build would write all
// 266 of them into the code that every start reads.
const FLAGS = import.meta.glob<string>("../../../web/public/flags/*.svg", {
	eager: true,
	import: "default",
	query: "?no-inline",
});
const CLASSES = import.meta.glob<string>(
	"../../../web/public/avatars/class/*.svg",
	{ eager: true, import: "default", query: "?url" }
);

const CURRENCIES = import.meta.glob<string>(
	"../../../web/public/art/currency/*-96.webp",
	{ eager: true, import: "default", query: "?url" }
);

// Shapes only: a mask never loads from another address, so these come along.
const STAT_SHAPES = import.meta.glob<string>(
	[
		"../../../web/public/hud/tf2/building-kills.webp",
		"../../../web/public/hud/tf2/{glyph,kills,leaderboard}/*.webp",
	],
	{ eager: true, import: "default", query: "?url" }
);

/** The website's path of each picture above, to its bundled URL. */
const BY_PATH = new Map(
	Object.entries({ ...CLASSES, ...CURRENCIES, ...STAT_SHAPES }).map(
		([file, url]) => [file.slice(file.indexOf("/public/") + 7), url]
	)
);

/** The bundled copy of a picture of the website ("/art/…"), or null. */
export function bundledArt(path: string): string | null {
	const [file = "", mark] = path.split("#");
	const url = BY_PATH.get(file);
	return url ? url + (mark ? `#${mark}` : "") : null;
}

/** File name without its ending (`.svg`) to its bundled URL. */
function byName(
	files: Record<string, string>,
	ending = ".svg"
): Map<string, string> {
	return new Map(
		Object.entries(files).map(([path, url]) => [
			path.slice(path.lastIndexOf("/") + 1, -ending.length),
			url,
		])
	);
}

const FLAG_URLS = byName(FLAGS);
const CLASS_URLS = byName(CLASSES);
const CURRENCY_URLS = byName(CURRENCIES, "-96.webp");

/** The website's art of a currency ("credits", "gems", "tickets"), or null. */
export function currencyArt(currency: string): string | null {
	return CURRENCY_URLS.get(currency) ?? null;
}

/** The flag picture of a two-letter country code, or null. */
export function flagUrl(code: string | null | undefined): string | null {
	const file = flagFile(code);
	return file ? (FLAG_URLS.get(file) ?? null) : null;
}

/**
 * The website's placeholder avatar for `seed` (the player's name): a TF2
 * class silhouette on a paint colour (components/core/class-avatar.tsx).
 */
export function classLook(seed: string | null | undefined): {
	href: string | null;
	style: CSSProperties;
} {
	const { tfClass, tones } = classAvatar(seed);
	const url = CLASS_URLS.get(tfClass);
	return {
		href: url ? `${url}#s` : null,
		style: {
			"--lit": tones.lit,
			background: `radial-gradient(72% 72% at 50% 36%, ${tones.glow}, ${tones.base} 55%, ${tones.edge})`,
			color: tones.ink,
		} as CSSProperties,
	};
}
