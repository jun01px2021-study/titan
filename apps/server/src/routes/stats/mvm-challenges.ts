// MvM mission challenges (#934 Machine Attacks, #950 30 Waves): the
// checklist catalogue and one player's completions, for the profile and the
// MvM page. Mounted on /api/stats/mvm-challenges by ../stats.ts.
//
//   GET /catalog            every pack, mission and challenge (names, win conditions)
//   GET /players/:steamId   the challenges that player has completed
import { MVM_CHALLENGE_PACKS, MvmChallengeProgress } from "@hype/game-contract";
import { Hono } from "hono";
import { z } from "zod";

import { type AppEnv, rateLimit, validate } from "../../lib/http";
import { describe } from "../../lib/route-meta";
import { mvmChallengeProgress } from "../../services/game/presentation-gamemodes/mvm-challenges";
import { publicCache } from "./shared";

const SteamParam = z.object({ steamId: z.string().regex(/^7656\d{13}$/) });

/** `GET /catalog`: MVM_CHALLENGE_PACKS as sent, keyed by pack, mission and challenge id. */
const MvmChallengeCatalog = z.object({
	packs: z.record(
		z.string(),
		z.object({
			missions: z.record(
				z.string(),
				z.object({
					challenges: z.record(
						z.string(),
						z.object({
							auto: z.boolean().optional(),
							desc: z.string(),
							name: z.string(),
							win: z.boolean().optional(),
						})
					),
					maps: z.array(z.string()),
					name: z.string(),
				})
			),
			name: z.string(),
		})
	),
});

export const mvmChallengeRoutes = new Hono<AppEnv>()
	.get(
		"/catalog",
		describe({
			response: MvmChallengeCatalog,
			summary: "Every MvM challenge pack, mission and challenge",
			tags: ["stats"],
		}),
		(c) => {
			publicCache(c);
			return c.json({ packs: MVM_CHALLENGE_PACKS });
		}
	)
	.get(
		"/players/:steamId",
		describe({
			response: MvmChallengeProgress,
			summary: "The MvM challenges a player has completed",
			tags: ["stats"],
		}),
		rateLimit({ key: "stats.mvmChallenges", max: 60, windowMs: 60_000 }),
		validate("param", SteamParam),
		async (c) => {
			const body = await mvmChallengeProgress(c.req.valid("param").steamId);
			publicCache(c);
			return c.json(body);
		}
	);
