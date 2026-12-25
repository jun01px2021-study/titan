// One mission file for a map the servers already have (titantf/titan#690):
// an admin uploads it and picks where it plays. The checks and the way into
// the mission pools: ../../../services/servers/mission-pools/upload.
import { MISSION_TIERS } from "@hype/contracts/staff-map-pools";
import {
	MISSION_FILE_MAX_BYTES,
	type MissionTarget,
} from "@hype/contracts/staff-mission-pools";
import {
	MISSION_UPLOAD_TARGETS_MAX,
	type MissionUploadResult,
} from "@hype/contracts/staff-mission-uploads";
import { type Context, Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	objectId,
	rateLimit,
	requireRole,
	validate,
} from "../../../lib/http";
import { idempotent } from "../../../lib/idempotency";
import { describe } from "../../../lib/route-meta";
import { staffActorOf } from "../../../lib/staff-audit";
import { logStaffAction } from "../../../services/admin/logs";
import { assertServersWithinScope } from "../../../services/admin/server-scope";
import { MISSION_NAME_TAKEN } from "../../../services/servers/mission-pools/shared";
import {
	MISSION_NEEDS_FIXES,
	uploadMission,
} from "../../../services/servers/mission-pools/upload";
import type { LogSave } from "../../../services/servers/templates/shared";

const target = z.discriminatedUnion("scope", [
	z.object({ scope: z.literal("global") }),
	z.object({ scope: z.literal("server"), serverId: objectId }),
	z.object({ scope: z.literal("template"), templateId: objectId }),
]) satisfies z.ZodType<MissionTarget>;

const resultResponse = z.object({
	added: z.array(target),
	alreadyThere: z.array(target),
	mission: z.object({
		label: z.string(),
		map: z.string(),
		name: z.string(),
		needsRafmod: z.boolean(),
		tier: z.enum(MISSION_TIERS),
		waves: z.number().int(),
	}),
}) satisfies z.ZodType<MissionUploadResult>;

/** The staff log rows of the upload, written in its transaction. */
const logAs =
	(c: Context<AppEnv>): LogSave =>
	(action, session) =>
		logStaffAction(staffActorOf(c), action, { session });

export const missionUploadRoutes = new Hono<AppEnv>().post(
	"/mission-uploads",
	describe({
		errors: [MISSION_NAME_TAKEN, MISSION_NEEDS_FIXES],
		response: resultResponse,
		status: 201,
		summary: "Upload a mission file for a map the servers have",
	}),
	requireRole("admin"),
	rateLimit({ key: "servers.mission-uploads", max: 30, windowMs: 60_000 }),
	idempotent(),
	validate(
		"json",
		z.object({
			file: z.string().trim().min(1).max(200),
			targets: z
				.array(target)
				.min(1, "Pick where the mission plays")
				.max(MISSION_UPLOAD_TARGETS_MAX),
			text: z
				.string()
				.min(1, "The file is empty")
				.max(MISSION_FILE_MAX_BYTES, "The file is too big"),
		})
	),
	async (c) =>
		c.json(
			await uploadMission(
				c.req.valid("json"),
				logAs(c),
				// Staff limited to some servers change only what those play.
				(serverIds) => assertServersWithinScope(staffActorOf(c), serverIds)
			),
			201
		)
);
