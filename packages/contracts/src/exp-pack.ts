// What a player is told about the levels of an EXP pack (#1938): on the pack's
// item text and once after it is used, in game and on the website.

export const EXP_PACK_NOTE = "Levels from packs don't give level rewards.";

/** The message after a pack was used. */
export const expPackMessage = (xp: number): string =>
	`You have applied ${xp} XP onto your account. ${EXP_PACK_NOTE}`;
