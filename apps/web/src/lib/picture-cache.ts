// How long browsers and Cloudflare keep the site's own pictures (public/).
// No imports and no path aliases: next.config.ts loads this file.

/**
 * A day, then the old copy is shown once more while a new one is fetched, for
 * up to a week. Never `immutable`: these names stay when a picture is drawn
 * again. A picture that must change at once gets a new name.
 */
export const PICTURE_CACHE =
	"public, max-age=86400, stale-while-revalidate=604800";

/**
 * Cloudflare asks again after ten minutes, so a picture drawn again under the
 * same name is out soon after a release and not a day later (#2042). When the
 * file is the same it only gets a short "not changed" answer. Browsers never
 * see this header: Cloudflare takes it off.
 */
export const PICTURE_EDGE_CACHE =
	"public, max-age=600, stale-while-revalidate=86400, stale-if-error=604800";

/**
 * Folders that hold nothing but pictures and fonts: country flags, the landing
 * art (the join MOTD's hero, #1262), the profile themes (#1616), their fonts
 * (#1835) and the site themes' pictures (#1784).
 */
export const PICTURE_ONLY_FOLDERS = [
	"flags",
	"fonts/theme",
	"landing",
	"looks",
	"site-themes",
	"themes",
] as const;

/**
 * Folders whose pictures are kept, but not the rest: they share their address
 * with pages (/servers/...) or hold data the code must match (/arcade).
 */
export const MIXED_FOLDERS = [
	"arcade",
	"art",
	"avatars",
	"brand",
	"demo",
	"downloads",
	"email",
	"events",
	"hud",
	"launcher",
	"legends",
	"level-badges",
	"og",
	"packs",
	"servers",
	"wardrobe",
] as const;

/** The next.config `headers()` sources that get PICTURE_CACHE. */
export const PICTURE_SOURCES: readonly string[] = [
	...PICTURE_ONLY_FOLDERS.map((folder) => `/${folder}/:path*`),
	`/:folder(${MIXED_FOLDERS.join("|")})/:file(.+\\.(?:avif|jpg|png|svg|webp))`,
];
