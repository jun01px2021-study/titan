// Work package: challenges
//
// Challenges, sets, rewards and community challenges, law modules.
// Mounted at /api/challenges by ./index.ts (pre-wired).
//
// GET    /hub                               challenges hub for the signed-in user (load_challenges.php)
// POST   /sets/:id/accept                   accept or re-enable a set (accept_challenge.php, disable.php)
// POST   /sets/:id/disable                  disable a set, progress kept (disable_challenge.php)
// POST   /sets/:id/unlock { gems }         unlock a set for the gems shown on the page (#190)
// POST   /redeem { code }                   redeem an event code (challenges.php ?code=)
// GET    /leaderboards/challenge/:id        the players who completed a challenge (?page=)
// GET    /leaderboards/set/:id              the players who completed a campaign (?page=)
// GET    /law-modules                       Titan LAW modules (law_modules.php)
// GET    /community                         current week + recent weeks + reward chests + your part
// GET    /community/weeks/:week             one week (for feed posts)
// /community/admin/**                      staff: the numbers behind the goal (./challenges/community-admin.ts)
// /factory/**                              staff: Challenge Factory (./challenges/factory.ts)
//
// Mutations take an `Idempotency-Key` header (sent by the web api client).
import { LawModuleModel } from "@hype/db";
import { Hono } from "hono";
import { z } from "zod";
import {
	type AppContext,
	type AppEnv,
	cacheFor,
	currentProfile,
	HttpError,
	objectId,
	rateLimit,
	requireUser,
	validate,
} from "../lib/http";
import { idempotent } from "../lib/idempotency";
import { describe } from "../lib/route-meta";
import { toPlainText } from "../lib/sanitize";
import {
	acceptSet,
	disableSet,
	redeemEventCode,
} from "../services/challenges/activation";
import {
	communityPartOf,
	communityWeekByNumber,
	currentCommunityWeek,
} from "../services/challenges/community";
import {
	communityChests,
	recentCommunityWeeks,
} from "../services/challenges/community-history";
import { MAX_GEM_PRICE, unlockSet } from "../services/challenges/gem-unlock";
import { buildHub } from "../services/challenges/hub";
import {
	CHALLENGE_BOARD_PAGE,
	challengeLeaderboard,
	setLeaderboard,
} from "../services/challenges/leaderboards";
import { RETIRED_MODULES } from "../services/challenges/mode-modules";
import { communityAdminRoutes } from "./challenges/community-admin";
import { factoryRoutes } from "./challenges/factory";

const TAGS = ["challenges"];
const idParam = z.object({ id: objectId });
const pageQuery = z.object({
	page: z.coerce.number().int().min(1).max(10_000).default(1),
});

/** `ActivationResult` (@hype/contracts/challenges). */
const activationResponse = z.object({
	activeCount: z.number().int(),
	categoryId: z.string(),
	setId: z.string(),
	setName: z.string(),
	status: z.enum(["accepted", "reenabled", "disabled", "redeemed", "unlocked"]),
});

function actorOf(c: AppContext) {
	const profile = currentProfile(c);
	return { steamId: profile.steamId, userId: profile.userId };
}

export const challengesRoutes = new Hono<AppEnv>()
	.get(
		"/hub",
		describe({ summary: "Campaign contracts hub", tags: TAGS }),
		requireUser,
		async (c) => {
			const profile = currentProfile(c);
			return c.json(await buildHub(profile.userId));
		}
	)
	.post(
		"/sets/:id/accept",
		describe({
			summary: "Accept or re-enable a campaign contract",
			tags: TAGS,
		}),
		requireUser,
		rateLimit({ key: "challenges.toggle", max: 30, windowMs: 60_000 }),
		idempotent(),
		validate("param", idParam),
		async (c) => {
			const { id } = c.req.valid("param");
			return c.json(await acceptSet(actorOf(c), id));
		}
	)
	.post(
		"/sets/:id/disable",
		describe({
			summary: "Disable a campaign contract (progress kept)",
			tags: TAGS,
		}),
		requireUser,
		rateLimit({ key: "challenges.toggle", max: 30, windowMs: 60_000 }),
		idempotent(),
		validate("param", idParam),
		async (c) => {
			const { id } = c.req.valid("param");
			return c.json(await disableSet(actorOf(c), id));
		}
	)
	.post(
		"/sets/:id/unlock",
		describe({
			response: activationResponse,
			summary: "Unlock a campaign contract with gems",
			tags: TAGS,
		}),
		requireUser,
		rateLimit({ key: "challenges.unlock", max: 10, windowMs: 60_000 }),
		idempotent(),
		validate("param", idParam),
		validate(
			"json",
			z.object({ gems: z.number().int().min(1).max(MAX_GEM_PRICE) })
		),
		async (c) => {
			const { id } = c.req.valid("param");
			const { gems } = c.req.valid("json");
			return c.json(await unlockSet(actorOf(c), id, gems));
		}
	)
	.post(
		"/redeem",
		describe({ summary: "Redeem an event code", tags: TAGS }),
		requireUser,
		rateLimit({ key: "challenges.redeem", max: 10, windowMs: 60_000 }),
		idempotent(),
		validate("json", z.object({ code: z.string().max(64) })),
		async (c) => {
			const { code } = c.req.valid("json");
			return c.json(await redeemEventCode(actorOf(c), code));
		}
	)
	.get(
		"/leaderboards/challenge/:id",
		describe({
			summary: `Players who completed a goal, first one first (${CHALLENGE_BOARD_PAGE} per page)`,
			tags: TAGS,
		}),
		validate("param", idParam),
		validate("query", pageQuery),
		async (c) => {
			const { id } = c.req.valid("param");
			const { page } = c.req.valid("query");
			const board = await challengeLeaderboard(id, { page });
			cacheFor(c, 2, { staleWhileRevalidate: 0 });
			return c.json(board);
		}
	)
	.get(
		"/leaderboards/set/:id",
		describe({
			summary: `Players who completed a campaign, first one first (${CHALLENGE_BOARD_PAGE} per page)`,
			tags: TAGS,
		}),
		validate("param", idParam),
		validate("query", pageQuery),
		async (c) => {
			const { id } = c.req.valid("param");
			const { page } = c.req.valid("query");
			const board = await setLeaderboard(id, { page });
			cacheFor(c, 2, { staleWhileRevalidate: 0 });
			return c.json(board);
		}
	)
	.get("/law-modules", async (c) => {
		const modules = await LawModuleModel.find({
			code: { $nin: [...RETIRED_MODULES] },
		})
			.sort({ code: 1 })
			.lean();
		cacheFor(c, 300);
		return c.json({
			items: modules.map((m) => ({
				code: m.code,
				description: toPlainText(m.description ?? ""),
				id: String(m._id),
				legacyId: typeof m.legacyId === "number" ? m.legacyId : null,
				special: toPlainText(m.special ?? ""),
			})),
		});
	})
	.get("/community", async (c) => {
		const [chests, current, recent] = await Promise.all([
			communityChests(),
			currentCommunityWeek(),
			recentCommunityWeeks(),
		]);
		// Per viewer, so never cached: the signed-in player's own points.
		const steamId = c.get("profile")?.steamId;
		const you =
			current && steamId ? await communityPartOf(current.id, steamId) : null;
		return c.json({ chests, current, recent, you });
	})
	.get(
		"/community/weeks/:week",
		validate(
			"param",
			z.object({ week: z.coerce.number().int().min(0).max(100_000) })
		),
		async (c) => {
			const { week } = c.req.valid("param");
			const view = await communityWeekByNumber(week);
			if (!view) {
				throw new HttpError(404, "NOT_FOUND", "Week not found");
			}
			return c.json(view);
		}
	)
	.route("/community/admin", communityAdminRoutes)
	.route("/factory", factoryRoutes);
