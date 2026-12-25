// The two pictures of a Titan 3D avatar (#1833). The player's browser sends
// one see-through picture of their in-game look, the cut. The server draws it
// on the backdrop item they wear (the team wall without one) and that drawn
// picture is the profile's `avatar`, so a place that shows a plain picture (a
// share card, a Discord message, the game) has the right backdrop with no
// work. The drawn picture's address names the cut, the team and the backdrop,
// so the site shows the cut on the live backdrop, moving as it does elsewhere.
//
//   <media>/uploads/<upload>.webp                      the cut
//   <media>/looks/<upload>/<team>-<backdrop|wall>.webp the drawn picture
//
// An avatar in an act that moves (#1969) has a third picture, the sheet: every
// moment of the act in a grid. The drawn picture's address names it, how many
// moments it has and how long they take, in tenths of a second:
//
//   <media>/uploads/<sheet>.webp                       the sheet
//   <media>/looks/<upload>/<team>-<backdrop|wall>.<sheet>-<frames>-<tenths>.webp
//
// In a list an avatar is small and there are many (#1996): there the server's
// small copy of the sheet plays, the same moments in smaller squares:
//
//   <media>/looks/<upload>/small-<sheet>.webp          the small sheet
//
// No zod: every page that draws a player imports this.
import { flairSlug } from "./flair-worn";

/** The team wall behind a look, shown where no backdrop is worn. */
export const AVATAR_TEAMS = ["red", "blu"] as const;
export type AvatarTeam = (typeof AVATAR_TEAMS)[number];

/** Moments in a row of a sheet; every row is full. */
export const SHEET_COLUMNS = 8;
/** The fewest and most moments of a sheet, and the longest film. */
export const SHEET_FRAMES = { max: 96, min: 16 } as const;
export const SHEET_MS = { max: 8000, min: 500 } as const;
/** One moment of the small sheet, in pixels: 48 on a sharp screen. */
export const SMALL_SHEET_CELL = 96;

/** The film of an act that moves, as the server keeps it. */
export interface LookFilm {
	frames: number;
	/** Once through, in milliseconds: whole tenths of a second. */
	ms: number;
	/** Id of the sheet's upload. */
	upload: string;
}

/** Storage key of the picture drawn on `backdrop` (none: the team wall). */
export const lookKey = (
	upload: string,
	team: AvatarTeam,
	backdrop?: string,
	film?: LookFilm
): string => {
	const moves = film
		? `.${film.upload}-${film.frames}-${Math.round(film.ms / 100)}`
		: "";
	return `looks/${upload}/${team}-${backdrop ? flairSlug(backdrop) : "wall"}${moves}.webp`;
};

/** Storage key of the small copy of `sheet`, the film of the cut `upload`. */
export const smallSheetKey = (upload: string, sheet: string): string =>
	`looks/${upload}/small-${sheet}.webp`;

// Media, upload, team, backdrop; sheet, moments, tenths of a second. No names:
// the website's compile target (ES2017) has no named groups.
const DRAWN =
	/^(.+)\/looks\/([0-9a-f]{32})\/(red|blu)-([a-z0-9-]+)(?:\.([0-9a-f]{32})-(\d{1,3})-(\d{1,3}))?\.webp$/u;

/** An act that moves, ready to play. */
export interface LookMotion {
	frames: number;
	ms: number;
	/** Address of the sheet. */
	sheet: string;
	/** Address of the small one, for lists; absent for one not saved yet. */
	small?: string;
}

export interface TitanLook {
	/** Id of the backdrop in the drawn picture; none is the team wall. */
	backdrop?: string;
	/** Address of the see-through picture. */
	cut: string;
	/** Absent for an avatar that holds still. */
	motion?: LookMotion;
	team: AvatarTeam;
}

/** What is in a drawn picture, by its address; null for any other picture. */
export function titanLook(
	address: string | null | undefined
): TitanLook | null {
	const parts = address ? DRAWN.exec(address) : null;
	if (!parts) {
		return null;
	}
	const [, media, upload, team, slug, sheet, frames, tenths] = parts;
	return {
		backdrop: slug === "wall" ? undefined : `backdrop-${slug}`,
		cut: `${media}/uploads/${upload}.webp`,
		...(sheet
			? {
					motion: {
						frames: Number(frames),
						ms: Number(tenths) * 100,
						sheet: `${media}/uploads/${sheet}.webp`,
						small: `${media}/${smallSheetKey(upload ?? "", sheet)}`,
					},
				}
			: {}),
		team: team === "blu" ? "blu" : "red",
	};
}
