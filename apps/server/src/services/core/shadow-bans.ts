// Which shadow bans (#261) are in force: neither lifted nor past their end.
// Asked by the staff services (../admin/shadow-bans.ts), an account move
// (../admin/account-moves/blockers.ts) and the game section
// (../game/server-admin/shadow-ban.ts). Nothing the player reads may ask it.

/** Mongo filter of the shadow bans in force at `now`. */
export const activeShadowBanFilter = (now: Date) => ({
	expiresAt: { $gt: now },
	liftedAt: null,
});
