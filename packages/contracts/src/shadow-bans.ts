// Shadow bans (#261): a cheater or griefer keeps playing on the official game
// servers, but deals no damage to other players and takes more from them
// (game/tf/addons/sourcemod/scripting/titan-admin/shadowban.sp). It only works
// while the player does not know, so everything here is for staff: no
// notification, no email, no public page and no route of the player's own.
//
// Shared by the API (/api/admin/users/:id/shadow-bans, /api/admin/shadow-bans)
// and the staff console.
import { z } from "zod";

export const SHADOW_BAN_LIMITS = {
	/**
	 * The most days there can be. What staff may give now is lower when a normal
	 * ban of that length needs a staff vote (`maxDays` of the response).
	 */
	maxDays: 30,
	maxLiftReason: 1000,
	maxReason: 300,
	minReason: 3,
} as const;

/** POST /api/admin/users/:id/shadow-bans. There is always an end date. */
export const shadowBanInputSchema = z.object({
	days: z.number().int().min(1).max(SHADOW_BAN_LIMITS.maxDays),
	/** Staff only. */
	reason: z
		.string()
		.trim()
		.min(SHADOW_BAN_LIMITS.minReason)
		.max(SHADOW_BAN_LIMITS.maxReason),
});
export type ShadowBanInput = z.infer<typeof shadowBanInputSchema>;

const shadowBanPerson = z.object({
	avatar: z.string().nullable(),
	id: z.string(),
	name: z.string(),
	steamId: z.string().nullable(),
});

export const shadowBanSchema = z.object({
	active: z.boolean(),
	/** The viewer may lift it. */
	canDecide: z.boolean(),
	createdAt: z.string(),
	expiresAt: z.string(),
	givenBy: shadowBanPerson.nullable(),
	id: z.string(),
	liftedAt: z.string().nullable(),
	liftedBy: shadowBanPerson.nullable(),
	liftReason: z.string().nullable(),
	reason: z.string(),
});
export type ShadowBanView = z.infer<typeof shadowBanSchema>;

/** GET /api/admin/users/:id/shadow-bans, newest first. */
export const shadowBansResponse = z.object({
	/** The viewer may give this player a shadow ban now. */
	canGive: z.boolean(),
	items: z.array(shadowBanSchema),
	/** The most days staff may give without a staff vote. */
	maxDays: z.number().int(),
});
export type ShadowBansResponse = z.infer<typeof shadowBansResponse>;

export const shadowBanGivenResponse = z.object({
	id: z.string(),
	ok: z.literal(true),
});
export type ShadowBanGivenResponse = z.infer<typeof shadowBanGivenResponse>;

export const shadowBanDoneResponse = z.object({ ok: z.literal(true) });
export type ShadowBanDoneResponse = z.infer<typeof shadowBanDoneResponse>;
