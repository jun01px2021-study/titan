// How long browsers and Cloudflare keep the site's own pictures (public/).
// No imports and no path aliases: next.config.ts loads this file.

/**
 * Browsers keep a picture for a day, then show the old copy once more while a
 * new one is fetched, for up to a week. Cloudflare asks again after ten minutes
 * (`s-maxage`), so a picture drawn again under the same name is out soon after
 * a release (#2042); for an unchanged file it only gets a short "not changed"
 * answer. Never `immutable`: these names stay when a picture is drawn again. A
 * picture that must change at once gets a new name.
 *
 * Keep both times in this one header, never in `CDN-Cache-Control`: Next.js
 * replaces `Cache-Control` on its "not found" page but leaves other headers, so
 * Cloudflare would keep that page for a picture that is there a minute later.
 */
export const PICTURE_CACHE =
	"public, max-age=86400, s-maxage=600, stale-while-revalidate=604800";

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
