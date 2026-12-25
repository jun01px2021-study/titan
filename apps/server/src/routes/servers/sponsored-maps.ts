// Maps on the panel of a sponsored server (titantf/titan#672): the owner and
// the co-admins upload a .bsp with its .nav in parts of 8 MiB, hand it in and
// see what staff said. As on the rest of the panel (./sponsored), the caller's
// rights are read again on every request and anybody else gets 404. Staff
// decide at /api/servers/admin/sponsored-maps (./admin/sponsored-maps).
//   GET    /api/servers/sponsored/:id/maps
//   POST   /api/servers/sponsored/:id/maps
//   POST   /api/servers/sponsored/map-part
//   POST   /api/servers/sponsored/:id/maps/:uploadId/submit
//   DELETE /api/servers/sponsored/:id/maps/:uploadId
// Contract: @hype/contracts/sponsored-map-uploads.
import {
	SPONSORED_MAP_FILES_MAX,
	SPONSORED_MAP_ROLLOUTS,
	SPONSORED_MAP_SHOWN_STATES,
} from "@hype/contracts/sponsored-map-uploads";
import { MAP_FILE_KINDS } from "@hype/contracts/staff-map-adds";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	currentUser,
	objectId,
	rateLimit,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { staffActorOf } from "../../lib/staff-audit";
import {
	MAP_ADD_RUNNING,
	MAP_NAME_TAKEN,
	MAP_PARTS_MISSING,
	UPLOADS_CLOSED,
} from "../../services/servers/map-adds/staff";
import { sponsoredAccess } from "../../services/servers/sponsored/access";
import {
	SPONSORED_MAP_SENT,
	SPONSORED_MAPS_FULL,
} from "../../services/servers/sponsored/map-shared";
import {
	addSponsoredMapPart,
	createSponsoredMap,
	sponsoredMaps,
	submitSponsoredMap,
	withdrawSponsoredMap,
} from "../../services/servers/sponsored/map-uploads";
import { callerOf, manage } from "./sponsored-caller";

const HOUR_MS = 60 * 60_000;
const FILE_NAME_MAX = 200;

const mapResponse = z.object({
	createdAt: z.string(),
	decidedAt: z.string().nullable(),
	files: z.array(
		z.object({
			kind: z.enum(MAP_FILE_KINDS),
			name: z.string(),
			size: z.number(),
		})
	),
	id: z.string(),
	map: z.string(),
	reason: z.string(),
	rollout: z.enum(SPONSORED_MAP_ROLLOUTS).nullable(),
	state: z.enum(SPONSORED_MAP_SHOWN_STATES),
	submittedAt: z.string().nullable(),
	upload: z
		.object({
			mine: z.boolean(),
			parts: z.array(
				z.object({ file: z.string(), got: z.array(z.number().int()) })
			),
		})
		.nullable(),
	uploadedBy: z.string(),
});
const listResponse = z.object({
	items: z.array(mapResponse),
	ready: z.boolean(),
});

const idParam = z.object({ id: objectId });
const uploadParam = z.object({ id: objectId, uploadId: objectId });
const partQuery = z.object({
	file: z.string().min(1).max(FILE_NAME_MAX),
	part: z.coerce.number().int().min(0),
	serverId: objectId,
	uploadId: objectId,
});

export const sponsoredMapRoutes = new Hono<AppEnv>()
	.get(
		"/:id/maps",
		describe({
			response: listResponse,
			summary: "The maps uploaded for my sponsored server",
		}),
		requireUser,
		validate("param", idParam),
		async (c) => {
			const access = await sponsoredAccess(
				callerOf(c),
				c.req.valid("param").id
			);
			return c.json(await sponsoredMaps(access, currentUser(c).id));
		}
	)
	.post(
		"/:id/maps",
		describe({
			errors: [
				MAP_NAME_TAKEN,
				MAP_ADD_RUNNING,
				SPONSORED_MAPS_FULL,
				UPLOADS_CLOSED,
			],
			response: mapResponse,
			summary: "Start to upload a map for my sponsored server",
		}),
		requireUser,
		rateLimit({ key: "servers.sponsored-maps", max: 20, windowMs: HOUR_MS }),
		idempotent(),
		validate("param", idParam),
		validate(
			"json",
			z.object({
				files: z
					.array(
						z.object({
							name: z.string().trim().min(1).max(FILE_NAME_MAX),
							size: z.number().int().min(0),
						})
					)
					.min(1, "Pick the files of a map")
					.max(SPONSORED_MAP_FILES_MAX, "Send one .bsp and its .nav file"),
			})
		),
		async (c) => {
			const { access, log } = await manage(c, c.req.valid("param").id);
			const { files } = c.req.valid("json");
			return c.json(
				await createSponsoredMap(access, files, staffActorOf(c), log)
			);
		}
	)
	.post(
		"/map-part",
		describe({
			description:
				"The body is the part itself: 8 MiB, only the last one is smaller. Sent again, a part replaces itself.",
			errors: [SPONSORED_MAP_SENT, UPLOADS_CLOSED],
			response: z.object({ got: z.array(z.number().int()) }),
			summary: "Send one part of a map file for my sponsored server",
		}),
		requireUser,
		rateLimit({
			key: "servers.sponsored-map-part",
			max: 240,
			windowMs: 10 * 60_000,
		}),
		validate("query", partQuery),
		async (c) => {
			const { serverId, ...part } = c.req.valid("query");
			// Before the body is read: nobody else gets to send 8 MiB.
			const access = await sponsoredAccess(callerOf(c), serverId);
			const bytes = new Uint8Array(await c.req.arrayBuffer());
			return c.json(
				await addSponsoredMapPart(access, part, bytes, currentUser(c).id)
			);
		}
	)
	.post(
		"/:id/maps/:uploadId/submit",
		describe({
			errors: [
				MAP_PARTS_MISSING,
				MAP_NAME_TAKEN,
				MAP_ADD_RUNNING,
				UPLOADS_CLOSED,
			],
			response: mapResponse,
			summary: "Send an uploaded map to staff",
		}),
		requireUser,
		rateLimit({
			key: "servers.sponsored-map-submit",
			max: 60,
			windowMs: HOUR_MS,
		}),
		idempotent(),
		validate("param", uploadParam),
		async (c) => {
			const { id, uploadId } = c.req.valid("param");
			const { access, log } = await manage(c, id);
			return c.json(
				await submitSponsoredMap(access, uploadId, currentUser(c).id, log)
			);
		}
	)
	.delete(
		"/:id/maps/:uploadId",
		describe({
			errors: [SPONSORED_MAP_SENT],
			response: z.object({ ok: z.literal(true) }),
			summary: "Delete an uploaded map before staff decided on it",
		}),
		requireUser,
		rateLimit({
			key: "servers.sponsored-map-delete",
			max: 60,
			windowMs: HOUR_MS,
		}),
		idempotent(),
		validate("param", uploadParam),
		async (c) => {
			const { id, uploadId } = c.req.valid("param");
			const { access, log } = await manage(c, id);
			await withdrawSponsoredMap(access, uploadId, log);
			return c.json({ ok: true as const });
		}
	);
