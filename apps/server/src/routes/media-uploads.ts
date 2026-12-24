// /api/media/uploads: pictures players upload for posts, banners and other
// fields, kept in the media bucket and served from its public address. Paths,
// limits and error codes are @hype/contracts/media-uploads.
//
//   GET     /status  whether uploads are set up, and the limits   anyone
//   POST    /        multipart "file": check, convert, store       signed in, not banned
//   DELETE  /:id     remove a picture                              uploader or staff
//
// With no bucket (any of MEDIA_S3_* or MEDIA_PUBLIC_URL unset) or no limit for
// all pictures together (MEDIA_UPLOADS_CAP_MB), POST answers 503
// MEDIA_NOT_SET_UP and /status says enabled: false, so every field falls back
// to its link box. Pictures can be removed as long as there is a bucket. At
// the limit POST answers 503 MEDIA_STORAGE_FULL. The upload has its own body limit (UPLOAD_BODY_LIMITS in
// app.ts); the type is read from the bytes (services/media/prepare).

import { hasRole } from "@hype/auth";
import {
	MEDIA_UPLOAD_ERROR_CODES as CODES,
	MEDIA_UPLOAD_LIMITS as LIMITS,
	MEDIA_UPLOAD_ATTEMPT_FIELD,
	MEDIA_UPLOAD_FIELD,
	type MediaUploadRemoved,
	type MediaUploadStatus,
} from "@hype/contracts/media-uploads";
import {
	mediaUploadFormSchema,
	mediaUploadParamSchema,
	mediaUploadRemovedSchema,
	mediaUploadSchema,
	mediaUploadStatusSchema,
} from "@hype/contracts/media-uploads-schemas";
import { noQuerySchema } from "@hype/contracts/tf2-shared/query";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	currentUser,
	rateLimit,
	requireUser,
	validate,
} from "../lib/http";
import { idempotent } from "../lib/idempotency";
import { describe } from "../lib/route-meta";
import { staffActorOf } from "../lib/staff-audit";
import { logStaffAction } from "../services/admin/logs";
import { forgetRemovedContestPicture } from "../services/contests/staff";
import { forgetRemovedAvatar } from "../services/core/avatar-choice";
import { forgetRemovedThemePicture } from "../services/flair/own-theme/pictures";
import {
	removeMedia,
	uploadMedia,
	uploadsEnabled,
} from "../services/media/uploads";
import { assertNotBanned } from "./chat/context";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const MB = 1024 * 1024;
const tags = ["media"];

/** The per-account request limits, by name, for the route tests. */
export const MEDIA_UPLOAD_RATE_LIMITS = {
	remove: {
		key: "media-uploads.remove",
		max: LIMITS.deletesPerHour,
		store: "mongo",
		windowMs: HOUR_MS,
	},
	upload: {
		key: "media-uploads.upload",
		max: LIMITS.requestsPerHour,
		store: "mongo",
		windowMs: HOUR_MS,
	},
} as const;

const status = (): MediaUploadStatus => ({
	enabled: uploadsEnabled(),
	limits: {
		animatedBytes: LIMITS.animatedBytes,
		perDay: LIMITS.perDay,
		perHour: LIMITS.perHour,
		stillBytes: LIMITS.stillBytes,
	},
});

export const mediaUploadRoutes = new Hono<AppEnv>()
	.get(
		"/status",
		describe({
			description:
				"enabled is false when the server has no media bucket or no limit for all pictures together: the site then offers the link box only.",
			errors: [{ code: "VALIDATION_ERROR", status: 400 }],
			response: mediaUploadStatusSchema,
			summary: "Whether picture uploads are set up, and their limits",
			tags,
		}),
		validate("query", noQuerySchema),
		(c) => {
			c.header("Cache-Control", "public, max-age=60");
			return c.json(status());
		}
	)
	.post(
		"/",
		describe({
			description: `Multipart with the file field "${MEDIA_UPLOAD_FIELD}": PNG, JPEG, WebP or GIF, read by its bytes. A still picture is at most ${LIMITS.stillBytes / MB} MB and is stored as WebP at most ${LIMITS.storedEdge} pixels a side, without metadata. An animated GIF or WebP is at most ${LIMITS.animatedBytes / MB} MB and is kept as sent, less its metadata. The same "${MEDIA_UPLOAD_ATTEMPT_FIELD}" again within a day gives the picture that try stored, for when the answer got lost. Each account may store ${LIMITS.perHour} pictures an hour and ${LIMITS.perDay} a day. All pictures together have a limit too: at it the answer is MEDIA_STORAGE_FULL until pictures are removed or the limit is raised.`,
			errors: [
				{ code: "VALIDATION_ERROR", status: 400 },
				{ code: CODES.tooLarge, status: 413 },
				{ code: CODES.notAPicture, status: 415 },
				{ code: CODES.dimensions, status: 422 },
				{ code: CODES.unreadable, status: 422 },
				{ code: CODES.hourlyCap, status: 429 },
				{ code: CODES.dailyCap, status: 429 },
				{ code: CODES.storageFailed, status: 502 },
				{ code: CODES.notSetUp, status: 503 },
				{ code: CODES.storageFull, status: 503 },
			],
			request: z.object({
				[MEDIA_UPLOAD_ATTEMPT_FIELD]: z
					.uuid()
					.optional()
					.describe("Names this try, so sending it again is safe"),
				[MEDIA_UPLOAD_FIELD]: z
					.string()
					.describe("The picture file (multipart/form-data)"),
			}),
			response: mediaUploadSchema,
			status: 201,
			summary: "Upload a picture",
			tags,
		}),
		requireUser,
		rateLimit(MEDIA_UPLOAD_RATE_LIMITS.upload),
		idempotent(),
		validate("form", mediaUploadFormSchema),
		async (c) => {
			assertNotBanned(c);
			const form = c.req.valid("form");
			const upload = await uploadMedia(
				currentUser(c).id,
				new Uint8Array(await form[MEDIA_UPLOAD_FIELD].arrayBuffer()),
				form[MEDIA_UPLOAD_ATTEMPT_FIELD]
			);
			return c.json(upload, 201);
		}
	)
	.delete(
		"/:id",
		describe({
			description:
				"The uploader or staff (mod and up) can remove a picture. Staff removing another player's picture is logged. A picture shown in a Workshop look stays with it: its uploader gets MEDIA_IN_WORKSHOP, only staff can remove it. One in an art contest stays while its entry does (MEDIA_IN_CONTEST); when staff remove it, the entry goes too.",
			errors: [
				{ code: "VALIDATION_ERROR", status: 400 },
				{ code: CODES.forbidden, status: 403 },
				{ code: CODES.notFound, status: 404 },
				{ code: CODES.inContest, status: 409 },
				{ code: CODES.inWorkshop, status: 409 },
				{ code: CODES.notSetUp, status: 503 },
			],
			response: mediaUploadRemovedSchema,
			summary: "Remove an uploaded picture",
			tags,
		}),
		requireUser,
		rateLimit(MEDIA_UPLOAD_RATE_LIMITS.remove),
		idempotent(),
		validate("param", mediaUploadParamSchema),
		validate("query", noQuerySchema),
		async (c) => {
			assertNotBanned(c);
			const user = currentUser(c);
			const { id } = c.req.valid("param");
			const removed = await removeMedia(
				{ id: user.id, staff: hasRole(user.role, "mod") },
				id
			);
			// A picture worn as the avatar ("My loadout") goes back to Steam.
			await forgetRemovedAvatar(id);
			// One in the player's own profile theme (#1783) becomes a plain blend.
			await forgetRemovedThemePicture(removed.ownerId, id);
			// One in an art contest (#404) takes its entry out, and says so.
			await forgetRemovedContestPicture(staffActorOf(c), id);
			if (removed.byStaff) {
				await logStaffAction(
					staffActorOf(c),
					`removed uploaded picture ${removed.key} of user ${removed.ownerId}`
				);
			}
			const body: MediaUploadRemoved = { removed: true };
			return c.json(body);
		}
	);
