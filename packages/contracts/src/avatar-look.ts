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
// No zod: every page that draws a player imports this.
import { flairSlug } from "./flair-worn";

/** The team wall behind a look, shown where no backdrop is worn. */
export const AVATAR_TEAMS = ["red", "blu"] as const;
export type AvatarTeam = (typeof AVATAR_TEAMS)[number];

/** Storage key of the picture drawn on `backdrop` (none: the team wall). */
export const lookKey = (
	upload: string,
	team: AvatarTeam,
	backdrop?: string
): string =>
	`looks/${upload}/${team}-${backdrop ? flairSlug(backdrop) : "wall"}.webp`;

// Media, upload, team, backdrop. No names: the website's compile target
// (ES2017) has no named groups.
const DRAWN = /^(.+)\/looks\/([0-9a-f]{32})\/(red|blu)-([a-z0-9-]+)\.webp$/u;

export interface TitanLook {
	/** Id of the backdrop in the drawn picture; none is the team wall. */
	backdrop?: string;
	/** Address of the see-through picture. */
	cut: string;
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
	const [, media, upload, team, slug] = parts;
	return {
		backdrop: slug === "wall" ? undefined : `backdrop-${slug}`,
		cut: `${media}/uploads/${upload}.webp`,
		team: team === "blu" ? "blu" : "red",
	};
}
