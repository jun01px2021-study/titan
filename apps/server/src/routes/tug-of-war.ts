// Black vs White (#380), a tug of war scored by XP. Mounted at
// /api/tug-of-war by ./index.ts.
//
//   GET  /               anyone  the rope, the sides, earlier events
//   POST /side           user    { eventId, side }   once per event
//   GET  /admin          admin   every event, and the packs that can be a reward
//   POST /admin/start    admin   starts an event now
//   POST /admin/end      admin   { eventId, reason } the side in front wins
//   POST /admin/cancel   admin   { eventId, reason } nobody wins
import {
	tugAdminSchema,
	tugPickSchema,
	tugStartSchema,
	tugStateSchema,
	tugStopSchema,
} from "@hype/contracts/tug-of-war";
import { ProfileModel } from "@hype/db";
import { Hono } from "hono";

import {
	type AppContext,
	type AppEnv,
	HttpError,
	rateLimit,
	requireRole,
	requireUser,
	validate,
} from "../lib/http";
import { idempotent } from "../lib/idempotency";
import { describe } from "../lib/route-meta";
import { staffActorOf } from "../lib/staff-audit";
import { pickSide, type TugViewer } from "../services/tug-of-war/side";
import {
	cancelTug,
	endTug,
	startTug,
	tugAdmin,
} from "../services/tug-of-war/staff";
import { getTugState } from "../services/tug-of-war/view";

const TAGS = ["tug-of-war"];
const OVER = { code: "TUG_OVER", status: 409 };

const pickLimit = rateLimit({ key: "tug.side", max: 10, windowMs: 60_000 });
const staffLimit = rateLimit({ key: "tug.staff", max: 20, windowMs: 60_000 });

/** The signed-in player; the profile gives the SteamID64. */
async function playerOf(c: AppContext): Promise<TugViewer> {
	const userId = String(c.get("user")?.id);
	const profile =
		c.get("profile") ??
		(await ProfileModel.findOne({ userId }, { steamId: 1 }).lean<{
			steamId?: string;
		}>());
	if (!profile?.steamId) {
		throw new HttpError(404, "PROFILE_NOT_FOUND", "Your profile is missing.");
	}
	return { steamId: profile.steamId, userId };
}

const tugAdminRoutes = new Hono<AppEnv>()
	.use(requireRole("admin"))
	.get(
		"/",
		describe({
			response: tugAdminSchema,
			summary: "Every Black vs White event, and the packs that can be a reward",
			tags: TAGS,
		}),
		async (c) => c.json(await tugAdmin())
	)
	.post(
		"/start",
		describe({
			errors: [
				{ code: "TUG_LIVE", status: 409 },
				{ code: "TUG_PACK_UNFIT", status: 409 },
			],
			response: tugAdminSchema,
			summary: "Start a Black vs White event now (audited)",
			tags: TAGS,
		}),
		staffLimit,
		idempotent(),
		validate("json", tugStartSchema),
		async (c) => c.json(await startTug(staffActorOf(c), c.req.valid("json")))
	)
	.post(
		"/end",
		describe({
			errors: [OVER],
			response: tugAdminSchema,
			summary: "End the event early, the side in front wins (audited)",
			tags: TAGS,
		}),
		staffLimit,
		idempotent(),
		validate("json", tugStopSchema),
		async (c) => c.json(await endTug(staffActorOf(c), c.req.valid("json")))
	)
	.post(
		"/cancel",
		describe({
			errors: [OVER],
			response: tugAdminSchema,
			summary: "Call the event off, nobody wins (audited)",
			tags: TAGS,
		}),
		staffLimit,
		idempotent(),
		validate("json", tugStopSchema),
		async (c) => c.json(await cancelTug(staffActorOf(c), c.req.valid("json")))
	);

export const tugOfWarRoutes = new Hono<AppEnv>()
	.get(
		"/",
		describe({
			response: tugStateSchema,
			summary: "Black vs White: the rope, both sides and the viewer's own side",
			tags: TAGS,
		}),
		async (c) => c.json(await getTugState(c.get("user")?.id ?? null))
	)
	.post(
		"/side",
		describe({
			errors: [
				OVER,
				{ code: "TUG_SIDE_PICKED", status: 409 },
				{ code: "PROFILE_NOT_FOUND", status: 404 },
			],
			response: tugStateSchema,
			summary: "Pick a side, once per event",
			tags: TAGS,
		}),
		requireUser,
		pickLimit,
		idempotent(),
		validate("json", tugPickSchema),
		async (c) => {
			const viewer = await playerOf(c);
			await pickSide(viewer, c.req.valid("json"));
			return c.json(await getTugState(viewer.userId));
		}
	)
	.route("/admin", tugAdminRoutes);
