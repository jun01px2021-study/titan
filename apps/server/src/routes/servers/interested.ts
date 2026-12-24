// "Interested" (#1922): who would play a server, a playlist or a mission if
// enough others would. `target` is an `interestedKey`.
//   GET  /api/servers/interested?target=       how many and who (public)
//   POST /api/servers/interested               { target } I am interested
//   POST /api/servers/interested/leave         { target } not any more
//   GET  /api/servers/interested/join?target=  where the Join button goes
import {
	type InterestedTarget,
	interestedInputSchema,
	interestedJoinSchema,
	interestedStateSchema,
	parseInterested,
} from "@hype/contracts/interested";
import { mongoose } from "@hype/db";
import { Hono } from "hono";

import {
	type AppContext,
	type AppEnv,
	currentProfile,
	currentUser,
	HttpError,
	rateLimit,
	requireUser,
	validate,
} from "../../lib/http";
import { describe } from "../../lib/route-meta";
import { readJoin } from "../../services/servers/interested/join";
import {
	addInterest,
	dropInterest,
	type InterestedPlayer,
	readInterest,
} from "../../services/servers/interested/service";
import { assertNotBanned } from "../chat/context";

const playerOf = (c: AppContext): InterestedPlayer => ({
	steamId: currentProfile(c).steamId,
	userId: new mongoose.Types.ObjectId(currentUser(c).id),
});

/** The schema let it through, so it reads back. */
function targetOf({ target }: { target: string }): InterestedTarget {
	const parsed = parseInterested(target);
	if (!parsed) {
		throw new HttpError(400, "BAD_TARGET", "Unknown target.");
	}
	return parsed;
}

export const interestedRoutes = new Hono<AppEnv>()
	.get(
		"/",
		describe({
			response: interestedStateSchema,
			summary: "Who is interested in a server, playlist or mission",
		}),
		validate("query", interestedInputSchema),
		async (c) => {
			c.header("Cache-Control", "no-store");
			return c.json(
				await readInterest(
					targetOf(c.req.valid("query")),
					c.get("user")?.id ?? null
				)
			);
		}
	)
	.post(
		"/",
		describe({
			response: interestedStateSchema,
			summary: "I am interested in a server, playlist or mission",
		}),
		requireUser,
		rateLimit({ key: "servers.interested", max: 60, windowMs: 60 * 60_000 }),
		validate("json", interestedInputSchema),
		async (c) => {
			assertNotBanned(c);
			return c.json(
				await addInterest(targetOf(c.req.valid("json")), playerOf(c))
			);
		}
	)
	.post(
		"/leave",
		describe({
			response: interestedStateSchema,
			summary: "I am not interested any more",
		}),
		requireUser,
		rateLimit({
			key: "servers.interestedLeave",
			max: 120,
			windowMs: 60 * 60_000,
		}),
		validate("json", interestedInputSchema),
		async (c) =>
			c.json(await dropInterest(targetOf(c.req.valid("json")), playerOf(c)))
	)
	.get(
		"/join",
		describe({
			response: interestedJoinSchema,
			summary: "Where interested players meet now",
		}),
		requireUser,
		rateLimit({ key: "servers.interestedJoin", max: 120, windowMs: 60_000 }),
		validate("query", interestedInputSchema),
		async (c) => {
			c.header("Cache-Control", "no-store");
			return c.json(
				await readJoin(
					targetOf(c.req.valid("query")),
					currentProfile(c).steamId
				)
			);
		}
	);
