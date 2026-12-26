// Work package: challenges — Challenge Factory (staff tooling, challenge_factory.php).
//
// GET    /factory                           staff: form options
// PUT    /factory/reward-limits             admin: rewards per player, day and week (#219)
// GET    /factory/items?q=                  staff: reward item search
// POST   /factory/sets                      staff: create a challenge pack
// POST   /factory/challenges                staff: create a challenge
// PATCH  /factory/sets/:id { enabled }      root: enable / disable a pack
// GET    /factory/sets/:id                  staff: a pack with its steps, to edit (#2089)
// PUT    /factory/sets/:id/content          staff: save its text, steps and rewards
import { hasRole } from "@hype/auth";
import { staffReasonSchema } from "@hype/contracts/admin";
import {
	MAX_FACTORY_STEPS,
	MAX_OPENS_AFTER_HOURS,
} from "@hype/contracts/challenge-factory";
import { factorySetDetailSchema } from "@hype/contracts/challenge-factory-schemas";
import { MAX_REWARD_LIMIT } from "@hype/contracts/challenge-reward-limit";
import {
	CHALLENGE_COMPLETIONS,
	MAX_CHALLENGE_OBJECTIVES,
} from "@hype/contracts/challenges";
import { Hono } from "hono";
import { z } from "zod";
import {
	type AppContext,
	type AppEnv,
	currentUser,
	objectId,
	rateLimit,
	requireRole,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { staffActorOf } from "../../lib/staff-audit";
import {
	createChallenge,
	createChallengeSet,
	factoryOptions,
	type Staff,
	searchRewardItems,
	setChallengeSetEnabled,
} from "../../services/challenges/factory";
import {
	challengeSetDetail,
	saveChallengeSet,
} from "../../services/challenges/factory-edit";
import {
	rewardLimits,
	saveRewardLimits,
} from "../../services/game/challenges-contracts/reward-limit";

const TAGS = ["challenges"];
const idParam = z.object({ id: objectId });

const rewardsSchema = z
	.array(
		z.object({
			itemId: objectId.toLowerCase(),
			quantity: z.number().int().min(1).max(1_000_000),
		})
	)
	.max(25)
	.default([]);

/** Paid challenges per player. null: no limit. */
const rewardLimit = z.number().int().min(1).max(MAX_REWARD_LIMIT).nullable();
const rewardLimitsSchema = z.object({
	perDay: rewardLimit,
	perWeek: rewardLimit,
});

const optionalDate = z
	.union([z.iso.datetime({ offset: true }), z.literal(""), z.null()])
	.optional()
	.transform((v) => (v ? new Date(v) : null));

const createSetSchema = z.object({
	categoryId: objectId,
	code: z.string().trim().max(64).default(""),
	description: z.string().trim().max(2000).default(""),
	expiresAt: optionalDate,
	name: z.string().trim().min(1).max(120),
	requirementSetIds: z.array(objectId).max(20).default([]),
	/** 0 = all, -1 = no set reward, N = any N. */
	rewardRequirement: z.number().int().min(-1).max(1000).default(0),
	rewards: rewardsSchema,
	unlockAt: optionalDate,
	/** 0 = unlimited. */
	uses: z.number().int().min(0).max(1_000_000).default(0),
});

/** One module with its rules and its goal. */
const goalFields = {
	lawModuleId: objectId,
	map: z.string().trim().max(200).default(""),
	parameters: z.string().trim().max(500).default(""),
	points: z.number().int().min(1).max(1_000_000_000),
};

const challengeFields = {
	description: z.string().trim().max(2000).default(""),
	name: z.string().trim().min(1).max(120),
	rewards: rewardsSchema,
	setId: objectId,
	unlockAt: optionalDate,
};

/** Several things to do: them all, or any one. */
const objectivesFields = {
	completion: z.enum(CHALLENGE_COMPLETIONS).default("all"),
	objectives: z
		.array(z.object({ ...goalFields, name: z.string().trim().min(1).max(120) }))
		.min(2)
		.max(MAX_CHALLENGE_OBJECTIVES),
};
const oneGoalFields = {
	...goalFields,
	// Never read a list that broke a rule above as a plain challenge.
	objectives: z.never().optional(),
};

/** A challenge with one module, or one with several `objectives` (#248). */
const createChallengeSchema = z.union([
	z.object({ ...challengeFields, ...objectivesFields }),
	z.object({ ...challengeFields, ...oneGoalFields }),
]);

/** The whole form of the editor; a step without a `goal` keeps its rules. */
const editSetSchema = z.object({
	description: z.string().trim().max(2000),
	name: z.string().trim().min(1).max(120),
	newPlayersOnly: z.boolean(),
	rewardRequirement: z.number().int().min(-1).max(1000),
	rewards: rewardsSchema,
	steps: z
		.array(
			z.object({
				description: z.string().trim().max(2000),
				goal: z
					.union([z.object(objectivesFields), z.object(oneGoalFields)])
					.nullable()
					.default(null),
				id: objectId.optional(),
				name: z.string().trim().min(1).max(120),
				opensAfterHours: z
					.number()
					.int()
					.min(1)
					.max(MAX_OPENS_AFTER_HOURS)
					.nullable()
					.default(null),
				points: z
					.array(z.number().int().min(1).max(1_000_000_000))
					.max(MAX_CHALLENGE_OBJECTIVES)
					.default([]),
				rewards: rewardsSchema,
			})
		)
		.min(1)
		.max(MAX_FACTORY_STEPS),
	version: z.string().max(40),
});

/** What the editor shows, and gets back after a save. */
const setDetailResponse = z.object({ set: factorySetDetailSchema });

function staffOf(c: AppContext): Staff {
	const user = currentUser(c);
	const profile = c.get("profile");
	return {
		isRoot: hasRole(user.role, "root"),
		name: profile?.name || user.name,
		steamId:
			profile?.steamId ?? (user.steamId as string | undefined | null) ?? null,
		userId: user.id,
	};
}

export const factoryRoutes = new Hono<AppEnv>()
	.use(requireRole("mod"))
	.get("/", async (c) => {
		const [options, limits] = await Promise.all([
			factoryOptions(staffOf(c)),
			rewardLimits(),
		]);
		const canEdit = hasRole(currentUser(c).role, "admin");
		return c.json({ ...options, rewardLimits: { ...limits, canEdit } });
	})
	.put(
		"/reward-limits",
		describe({
			response: rewardLimitsSchema,
			summary: "Limit the challenge rewards per player (audited)",
			tags: TAGS,
		}),
		requireRole("admin"),
		idempotent(),
		validate("json", rewardLimitsSchema.extend(staffReasonSchema.shape)),
		async (c) => {
			const { reason, ...limits } = c.req.valid("json");
			return c.json(await saveRewardLimits(limits, staffActorOf(c), reason));
		}
	)
	.get(
		"/items",
		validate("query", z.object({ q: z.string().max(100).default("") })),
		async (c) => {
			const { q } = c.req.valid("query");
			return c.json({
				items: await searchRewardItems(q, {
					isRoot: staffOf(c).isRoot,
					seasonLooks: true,
				}),
			});
		}
	)
	.post(
		"/sets",
		describe({
			status: 201,
			summary: "Create a campaign contract",
			tags: TAGS,
		}),
		rateLimit({ key: "challenges.factory", max: 30, windowMs: 60_000 }),
		idempotent(),
		validate("json", createSetSchema),
		async (c) => {
			const body = c.req.valid("json");
			const set = await createChallengeSet(staffOf(c), {
				...body,
				expiresAt: body.expiresAt ?? null,
				unlockAt: body.unlockAt ?? null,
			});
			return c.json({ set }, 201);
		}
	)
	.post(
		"/challenges",
		describe({ status: 201, summary: "Create a campaign goal", tags: TAGS }),
		rateLimit({ key: "challenges.factory", max: 30, windowMs: 60_000 }),
		idempotent(),
		validate("json", createChallengeSchema),
		async (c) => {
			const body = c.req.valid("json");
			const challenge = await createChallenge(staffOf(c), {
				...body,
				unlockAt: body.unlockAt ?? null,
			});
			return c.json({ challenge }, 201);
		}
	)
	.patch(
		"/sets/:id",
		describe({ summary: "Enable or disable a campaign contract", tags: TAGS }),
		requireRole("root"),
		idempotent(),
		validate("param", idParam),
		validate("json", z.object({ enabled: z.boolean() })),
		async (c) => {
			const { id } = c.req.valid("param");
			const { enabled } = c.req.valid("json");
			return c.json({
				set: await setChallengeSetEnabled(id, enabled, staffOf(c)),
			});
		}
	)
	.get(
		"/sets/:id",
		describe({
			response: setDetailResponse,
			summary: "A campaign contract with its steps, goals and rewards",
			tags: TAGS,
		}),
		validate("param", idParam),
		async (c) =>
			c.json({
				set: await challengeSetDetail(staffOf(c), c.req.valid("param").id),
			})
	)
	.put(
		"/sets/:id/content",
		describe({
			response: setDetailResponse,
			summary: "Change the text, steps and rewards of a campaign contract",
			tags: TAGS,
		}),
		rateLimit({ key: "challenges.factory", max: 30, windowMs: 60_000 }),
		idempotent(),
		validate("param", idParam),
		validate("json", editSetSchema),
		async (c) => {
			const { id } = c.req.valid("param");
			return c.json({
				set: await saveChallengeSet(staffOf(c), id, c.req.valid("json")),
			});
		}
	);
