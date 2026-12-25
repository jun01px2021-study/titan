// Maps the owners of sponsored servers uploaded (titantf/titan#672): mods can
// look; admins download the files, approve or refuse, as with every map staff
// add (./map-adds). Approved, a map goes the way of those. The owner's side:
// ../sponsored-maps.
import {
	SPONSORED_MAP_REASON_MAX,
	SPONSORED_MAP_REASON_MIN,
	SPONSORED_MAP_SHOWN_STATES,
} from "@hype/contracts/sponsored-map-uploads";
import { SPONSORED_ROLES } from "@hype/contracts/sponsored-server-panel";
import {
	MAP_ADD_PLACES_MAX,
	MAP_FILE_KINDS,
} from "@hype/contracts/staff-map-adds";
import { Hono } from "hono";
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
import { staffPlaceShape } from "../../../services/servers/format";
import {
	MAP_ADD_RUNNING,
	MAP_NAME_TAKEN,
	UPLOADS_CLOSED,
} from "../../../services/servers/map-adds/staff";
import {
	approveSponsoredMap,
	refuseSponsoredMap,
	sponsoredMapFile,
	sponsoredMapReviews,
} from "../../../services/servers/sponsored/map-review";
import {
	SPONSOR_ENDED,
	SPONSORED_MAP_NOT_WAITING,
} from "../../../services/servers/sponsored/map-shared";
import { idParam, text } from "./shared";

const FILE_NAME_MAX = 200;
const FILE_NAME_RE = /[^\w.-]+/g;

const ids = z.array(objectId).max(MAP_ADD_PLACES_MAX).default([]);

const reviewResponse = z.object({
	decidedAt: z.string().nullable(),
	decidedBy: z.string(),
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
	server: z.object({ ...staffPlaceShape, id: z.string() }).nullable(),
	state: z.enum(SPONSORED_MAP_SHOWN_STATES),
	submittedAt: z.string().nullable(),
	uploadedBy: z.object({
		name: z.string(),
		role: z.enum(SPONSORED_ROLES),
		steamId: z.string(),
	}),
});

export const sponsoredMapReviewRoutes = new Hono<AppEnv>()
	.get(
		"/sponsored-maps",
		describe({
			response: z.object({ items: z.array(reviewResponse) }),
			summary: "Maps sponsors uploaded: those that wait, then the last decided",
		}),
		requireRole("mod"),
		async (c) => c.json(await sponsoredMapReviews())
	)
	.post(
		"/sponsored-maps/:id/approve",
		describe({
			description:
				"The sponsored server always gets the map; the body adds more places. Only the bytes that were checked go out.",
			errors: [
				SPONSORED_MAP_NOT_WAITING,
				SPONSOR_ENDED,
				MAP_NAME_TAKEN,
				MAP_ADD_RUNNING,
				UPLOADS_CLOSED,
			],
			response: reviewResponse,
			summary: "Approve a sponsor's map and add it to the servers",
		}),
		requireRole("admin"),
		idempotent(),
		validate("param", idParam),
		validate(
			"json",
			z.object({ poolIds: ids, serverIds: ids, templateIds: ids })
		),
		async (c) =>
			c.json(
				await approveSponsoredMap(
					c.req.valid("param").id,
					c.req.valid("json"),
					staffActorOf(c)
				)
			)
	)
	.post(
		"/sponsored-maps/:id/refuse",
		describe({
			errors: [SPONSORED_MAP_NOT_WAITING],
			response: reviewResponse,
			summary: "Refuse a sponsor's map; they read the reason",
		}),
		requireRole("admin"),
		idempotent(),
		validate("param", idParam),
		validate(
			"json",
			z.object({
				reason: text(SPONSORED_MAP_REASON_MAX).pipe(
					z.string().min(SPONSORED_MAP_REASON_MIN, "Write why")
				),
			})
		),
		async (c) =>
			c.json(
				await refuseSponsoredMap(
					c.req.valid("param").id,
					c.req.valid("json").reason,
					staffActorOf(c)
				)
			)
	)
	.get(
		"/sponsored-maps/:id/files/:name",
		describe({
			contentType: "application/octet-stream",
			description: "Sent as a file download (Content-Disposition: attachment).",
			errors: [SPONSORED_MAP_NOT_WAITING],
			summary: "Download a file of a sponsor's map before deciding",
		}),
		requireRole("admin"),
		rateLimit({
			key: "servers.sponsored-map-download",
			max: 30,
			windowMs: 60_000,
		}),
		validate(
			"param",
			idParam.extend({ name: z.string().min(1).max(FILE_NAME_MAX) })
		),
		async (c) => {
			const { id, name } = c.req.valid("param");
			const file = await sponsoredMapFile(id, name, staffActorOf(c));
			const safe = file.name.replace(FILE_NAME_RE, "_");
			return new Response(file.body, {
				headers: {
					"Cache-Control": "no-store",
					"Content-Disposition": `attachment; filename="${safe}"`,
					"Content-Length": String(file.size),
					"Content-Type": "application/octet-stream",
					"X-Content-Type-Options": "nosniff",
				},
				status: 200,
			});
		}
	);
