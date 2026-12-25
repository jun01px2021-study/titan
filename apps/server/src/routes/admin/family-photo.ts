// The Titan Family Photo (#385) for staff. Mounted at /api/admin by
// ../admin.ts. Every change is in the staff log
// (services/events/family-photo/admin.ts).
//
//   GET  /family-photo               admin  every weekend and its map poll
//   PUT  /family-photo/server        admin  the server the photos are taken on
//   POST /family-photo               admin  add a weekend on another date
//   POST /family-photo/:day/cancel   admin  take a weekend off the calendar
import {
	familyPhotoCancelSchema,
	familyPhotoDayParamSchema,
	familyPhotoServerInputSchema,
	familyPhotoStartSchema,
	staffFamilyPhotosSchema,
} from "@hype/contracts/family-photo";
import { Hono } from "hono";

import {
	type AppEnv,
	rateLimit,
	requireAccess,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import {
	cancelFamilyPhoto,
	savePhotoServer,
	staffFamilyPhotos,
	startFamilyPhoto,
} from "../../services/events/family-photo/admin";
import { actorOf } from "./shared";

const writeLimit = rateLimit({
	key: "admin.family-photo.write",
	max: 30,
	store: "memory",
	windowMs: 60_000,
});

const BAD_REQUEST = { code: "BAD_REQUEST", status: 400 } as const;
const CONFLICT = { code: "CONFLICT", status: 409 } as const;
const NOT_FOUND = { code: "NOT_FOUND", status: 404 } as const;

export const familyPhotoAdminRoutes = new Hono<AppEnv>()
	.get(
		"/family-photo",
		describe({
			response: staffFamilyPhotosSchema,
			summary: "The family photo weekends, their map polls and the server",
		}),
		requireAccess("familyPhoto"),
		async (c) => c.json(await staffFamilyPhotos())
	)
	.put(
		"/family-photo/server",
		describe({
			errors: [BAD_REQUEST],
			response: staffFamilyPhotosSchema,
			summary: "Set the server the family photos are taken on",
		}),
		requireAccess("familyPhoto"),
		writeLimit,
		idempotent(),
		validate("json", familyPhotoServerInputSchema),
		async (c) => c.json(await savePhotoServer(actorOf(c), c.req.valid("json")))
	)
	.post(
		"/family-photo",
		describe({
			errors: [BAD_REQUEST, CONFLICT],
			response: staffFamilyPhotosSchema,
			summary: "Add a family photo weekend",
		}),
		requireAccess("familyPhoto"),
		writeLimit,
		idempotent(),
		validate("json", familyPhotoStartSchema),
		async (c) => c.json(await startFamilyPhoto(actorOf(c), c.req.valid("json")))
	)
	.post(
		"/family-photo/:day/cancel",
		describe({
			errors: [NOT_FOUND, CONFLICT],
			response: staffFamilyPhotosSchema,
			summary: "Take a family photo weekend off the calendar",
		}),
		requireAccess("familyPhoto"),
		writeLimit,
		idempotent(),
		validate("param", familyPhotoDayParamSchema),
		validate("json", familyPhotoCancelSchema),
		async (c) =>
			c.json(
				await cancelFamilyPhoto(
					actorOf(c),
					c.req.valid("param").day,
					c.req.valid("json").reason
				)
			)
	);
