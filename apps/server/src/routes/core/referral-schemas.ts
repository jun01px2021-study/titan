// Answers of the public referral routes in `/api/openapi.json` (documentation
// only). Types for clients: `@hype/contracts/referrals`.
import { z } from "zod";

export const referralRulesSchema = z.object({
	claimWindowMs: z
		.number()
		.int()
		.describe("Time to say who invited you, from the first join on a server"),
	maxPaidPer30Days: z.number().int(),
	maxPaidTotal: z.number().int(),
	minLevel: z.number().int(),
	minPlaySeconds: z.number().int(),
	qualifyDays: z.number().int(),
	rewardGems: z.number().int().describe("Gems paid to each side"),
});

export const referralInviteSchema = z.object({
	code: z.string(),
	player: z
		.object({
			avatar: z.string(),
			legacyId: z.number().int().nullable(),
			level: z.number().int(),
			name: z.string(),
			nameColor: z.string(),
			steamId: z.string(),
			userId: z.string(),
			username: z.string().nullable(),
		})
		.describe("The player who invites"),
	rules: referralRulesSchema,
	server: z
		.object({
			connectUrl: z.string(),
			hostname: z.string(),
			id: z.string(),
			mapName: z.string(),
			players: z.number().int(),
			slots: z.number().int(),
		})
		.nullable()
		.describe("The listed server they are on now; null when none"),
});
