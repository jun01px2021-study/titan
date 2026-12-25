// What a player is told about an EXP pack: it gives the XP on its label and no
// boost counts (#2050), and its levels pay nothing (#1938). It is on the pack's
// item text and once after it is used, in game and on the website.

export const EXP_PACK_NOTE =
	"Boosts don't apply to packs, and levels from packs don't give level rewards.";

/** The message after a pack was used: `xp` is the amount on its label. */
export const expPackMessage = (xp: number): string =>
	`You have applied ${xp.toLocaleString("en-US")} XP onto your account. ${EXP_PACK_NOTE}`;
