// Work package: gallery submissions. Mounted at /api/gallery/submissions
// (before the walls' /api/gallery/:set). Paths, limits and codes are
// @hype/contracts/gallery-submissions; the work is in
// services/gallery/submissions*.
//
//   GET    /status                open or closed, and the limits  public
//   GET    /mine                  the caller's submissions        signed in
//   POST   /                      send a screenshot (multipart)   signed in, not banned
//   GET    /:id/image             the picture                     uploader or staff
//   DELETE /:id                   take back a pending or          uploader
//                                 turned down one
//   The /admin routes are "gallery" of @hype/contracts/staff-access: mod while
//   the owner has not changed it (#498).
//   GET    /admin                 the staff queue                 mod
//   POST   /admin/:id/accept      onto the weare wall or into     mod
//                                 its map's gallery
//   POST   /admin/:id/reject      turn down with a reason         mod
//   POST   /admin/:id/take-down   take an accepted one down again mod
//   POST   /admin/pictures/:set/:key/take-down  take any picture down  mod
//                                 (./gallery-picture-take-down.ts)
//   GET    /admin/bans            who may not submit              mod
//   PUT    /admin/bans/:userId    stop a player submitting        mod
//   DELETE /admin/bans/:userId    let them submit again           mod
//   PUT    /admin/map-pictures/:key/thumbnail  the map's thumbnail  mod
//   DELETE /admin/map-pictures/:key/thumbnail  the usual one again  mod
//
// Sending a video in and watching it: ./gallery-videos.ts.
import {
	GALLERY_SUBMISSION_ERROR_CODES as CODES,
	GALLERY_SUBMISSION_FIELDS as FIELDS,
	GALLERY_PLACES,
	GALLERY_SUBMISSION_LIMITS as LIMITS,
} from "@hype/contracts/gallery-submissions";
import {
	galleryAcceptBodySchema,
	galleryAdminPageSchema,
	galleryAdminQuerySchema,
	galleryBanBodySchema,
	galleryBanParamSchema,
	galleryBanResultSchema,
	galleryBansSchema,
	galleryDecisionSchema,
	galleryDeleteResultSchema,
	galleryMySubmissionsSchema,
	galleryPictureKeyParamSchema,
	galleryRejectBodySchema,
	gallerySubmissionIdParamSchema,
	gallerySubmissionSchema,
	gallerySubmissionsOpenSchema,
	gallerySubmitFormSchema,
	galleryThumbnailResultSchema,
} from "@hype/contracts/gallery-submissions-schemas";
import { noQuerySchema } from "@hype/contracts/tf2-shared/query";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	currentUser,
	rateLimit,
	requireAccess,
	requireUser,
	validate,
} from "../lib/http";
import { idempotent } from "../lib/idempotency";
import { describe } from "../lib/route-meta";
import { staffActorOf } from "../lib/staff-audit";
import { mayUse } from "../services/core/staff-access";
import {
	clearMapThumbnail,
	setMapThumbnail,
} from "../services/gallery/map-thumbnail";
import {
	mySubmissions,
	submissionImage,
	submissionsOpen,
	submitScreenshot,
} from "../services/gallery/submissions";
import {
	adminRow,
	banSubmitter,
	listSubmissionsForStaff,
	listSubmitBans,
	unbanSubmitter,
} from "../services/gallery/submissions-admin";
import {
	acceptSubmission,
	rejectSubmission,
} from "../services/gallery/submissions-decide";
import { deleteMySubmission } from "../services/gallery/submissions-delete";
import { takeDownSubmission } from "../services/gallery/submissions-take-down";
import { assertNotBanned } from "./chat/context";
import { pictureTakeDownRoutes } from "./gallery-picture-take-down";
import { galleryVideoRoutes } from "./gallery-videos";

const tags = ["gallery"];
const MINUTE_MS = 60_000;

/** Per-account limits, by name, for the route tests. */
export const GALLERY_SUBMISSION_RATE_LIMITS = {
	/** Bursts; the daily cap (LIMITS.perDay) is counted in the service. */
	submit: {
		key: "gallery.submit",
		max: 10,
		store: "mongo",
		windowMs: 10 * MINUTE_MS,
	},
	image: {
		key: "gallery.submission-image",
		max: 120,
		store: "memory",
		windowMs: MINUTE_MS,
	},
	remove: {
		key: "gallery.submission-delete",
		max: 30,
		store: "memory",
		windowMs: MINUTE_MS,
	},
	staff: {
		key: "gallery.submissions-staff",
		max: 120,
		store: "memory",
		windowMs: MINUTE_MS,
	},
} as const;

const staffLimit = rateLimit(GALLERY_SUBMISSION_RATE_LIMITS.staff);
const decided = [
	{ code: "VALIDATION_ERROR", status: 400 },
	{ code: CODES.notFound, status: 404 },
	{ code: CODES.alreadyDecided, status: 409 },
	{ code: CODES.closed, status: 503 },
] as const;

const thumbnailErrors = [
	{ code: "VALIDATION_ERROR", status: 400 },
	{ code: CODES.pictureNotFound, status: 404 },
	{ code: CODES.closed, status: 503 },
] as const;

const playerRoutes = new Hono<AppEnv>()
	.get(
		"/status",
		describe({
			description:
				"open is false when the server has no storage for submissions: the site then links to Discord only. videos is false when it takes screenshots only.",
			errors: [{ code: "VALIDATION_ERROR", status: 400 }],
			response: gallerySubmissionsOpenSchema,
			summary:
				"Whether the We Are Titan wall takes screenshots, and the limits",
			tags,
		}),
		validate("query", noQuerySchema),
		(c) => {
			c.header("Cache-Control", "public, max-age=60");
			return c.json(submissionsOpen());
		}
	)
	.get(
		"/mine",
		describe({
			response: galleryMySubmissionsSchema,
			summary:
				"The signed-in player's screenshot submissions (newest first), today's count, the limits and any ban",
			tags,
		}),
		requireUser,
		validate("query", noQuerySchema),
		async (c) => {
			c.header("Cache-Control", "private, no-store");
			return c.json(await mySubmissions(currentUser(c).id));
		}
	)
	.post(
		"/",
		describe({
			description: `Multipart: "${FIELDS.file}" (JPG, PNG or still WebP, read by its bytes, at most ${LIMITS.uploadBytes / 1024 / 1024} MB, ${LIMITS.minWidth}×${LIMITS.minHeight} to ${LIMITS.maxEdge} pixels a side), "${FIELDS.year}" (the one year it was taken, 2007 to now), "${FIELDS.caption}" and "${FIELDS.map}" (optional), "${FIELDS.place}"=map for the gallery of that map instead of the wall (then "${FIELDS.map}" is needed and has to be a map we know), "${FIELDS.own}"=true, "${FIELDS.showName}"=false to stay unnamed. Kept privately as WebP without metadata until staff decide. ${LIMITS.perDay} a day (UTC).`,
			errors: [
				{ code: "VALIDATION_ERROR", status: 400 },
				{ code: CODES.banned, status: 403 },
				{ code: CODES.duplicate, status: 409 },
				{ code: CODES.tooLarge, status: 413 },
				{ code: CODES.notAPicture, status: 415 },
				{ code: CODES.animated, status: 422 },
				{ code: CODES.dimensions, status: 422 },
				{ code: CODES.tooSmall, status: 422 },
				{ code: CODES.unknownMap, status: 422 },
				{ code: CODES.unreadable, status: 422 },
				{ code: CODES.dailyLimit, status: 429 },
				{ code: CODES.closed, status: 503 },
			],
			request: z.object({
				[FIELDS.caption]: z.string().optional(),
				[FIELDS.file]: z
					.string()
					.describe("The screenshot file (multipart/form-data)"),
				[FIELDS.map]: z.string().optional(),
				[FIELDS.own]: z.literal("true"),
				[FIELDS.place]: z.enum(GALLERY_PLACES).optional(),
				[FIELDS.showName]: z.enum(["true", "false"]).optional(),
				[FIELDS.year]: z.string(),
			}),
			response: gallerySubmissionSchema,
			status: 201,
			summary:
				"Send a TF2 screenshot in for the We Are Titan wall or a map's gallery",
			tags,
		}),
		requireUser,
		rateLimit(GALLERY_SUBMISSION_RATE_LIMITS.submit),
		idempotent(),
		validate("form", gallerySubmitFormSchema),
		async (c) => {
			assertNotBanned(c);
			const form = c.req.valid("form");
			const file = form[FIELDS.file];
			const user = currentUser(c);
			const submission = await submitScreenshot(
				{ id: user.id, steamId: (user.steamId as string | null) ?? null },
				{
					bytes: new Uint8Array(await file.arrayBuffer()),
					caption: form[FIELDS.caption],
					fileName: file.name,
					map: form[FIELDS.map],
					place: form[FIELDS.place],
					showName: form[FIELDS.showName],
					year: form[FIELDS.year],
				}
			);
			return c.json(submission, 201);
		}
	)
	.get(
		"/:id/image",
		describe({
			contentType: "image/webp",
			description:
				"Only the uploader and staff. Pending: the kept file. Accepted: a redirect to the wall's picture.",
			errors: [{ code: CODES.notFound, status: 404 }],
			summary: "The picture of a screenshot submission",
			tags,
		}),
		requireUser,
		rateLimit(GALLERY_SUBMISSION_RATE_LIMITS.image),
		validate("param", gallerySubmissionIdParamSchema),
		async (c) => {
			const user = currentUser(c);
			const image = await submissionImage(c.req.valid("param").id, {
				id: user.id,
				staff: await mayUse(user.role, "gallery"),
			});
			c.header("Cache-Control", "private, max-age=300");
			c.header("Vary", "Cookie");
			if (!image) {
				return c.json(
					{ error: { code: CODES.notFound, message: "No such picture." } },
					404
				);
			}
			if (image.kind === "redirect") {
				return c.redirect(image.url, 302);
			}
			c.header("Content-Type", "image/webp");
			c.header("X-Content-Type-Options", "nosniff");
			c.header("Content-Disposition", 'inline; filename="screenshot.webp"');
			return c.body(image.bytes, 200);
		}
	)
	.delete(
		"/:id",
		describe({
			description:
				"Only your own. One waiting for staff leaves the queue and its kept file is deleted; a turned down one leaves your list. One on the wall stays (409).",
			errors: [
				{ code: "VALIDATION_ERROR", status: 400 },
				{ code: CODES.notFound, status: 404 },
				{ code: CODES.alreadyDecided, status: 409 },
			],
			response: galleryDeleteResultSchema,
			summary: "Delete your own pending or turned down screenshot submission",
			tags,
		}),
		requireUser,
		rateLimit(GALLERY_SUBMISSION_RATE_LIMITS.remove),
		idempotent(),
		validate("param", gallerySubmissionIdParamSchema),
		async (c) => {
			await deleteMySubmission(currentUser(c).id, c.req.valid("param").id);
			return c.json({ deleted: true as const });
		}
	);

const staffRoutes = new Hono<AppEnv>()
	.get(
		"/",
		describe({
			response: galleryAdminPageSchema,
			summary:
				"Staff queue of screenshot submissions by status (pending oldest first), with each uploader's history",
			tags,
		}),
		requireAccess("gallery"),
		staffLimit,
		validate("query", galleryAdminQuerySchema),
		async (c) => {
			c.header("Cache-Control", "private, no-store");
			return c.json(await listSubmissionsForStaff(c.req.valid("query")));
		}
	)
	.post(
		"/:id/accept",
		describe({
			description:
				"Writes the wall's widths and original (and the file of a video) to the public bucket and adds the picture to the weare wall, or to its map's gallery (place \"map\", which keeps a map we know). caption/map: null clears, absent keeps the player's. year: absent keeps the player's.",
			errors: [
				...decided,
				{ code: CODES.fileGone, status: 410 },
				{ code: CODES.unknownMap, status: 422 },
			],
			request: galleryAcceptBodySchema,
			response: galleryDecisionSchema,
			summary:
				"Accept a screenshot submission onto the We Are Titan wall or into its map's gallery",
			tags,
		}),
		requireAccess("gallery"),
		staffLimit,
		idempotent(),
		validate("param", gallerySubmissionIdParamSchema),
		validate("json", galleryAcceptBodySchema),
		async (c) => {
			const body = c.req.valid("json");
			const row = await acceptSubmission(
				staffActorOf(c),
				c.req.valid("param").id,
				body
			);
			return c.json({ submission: await adminRow(row) });
		}
	)
	.post(
		"/:id/reject",
		describe({
			description:
				'A preset reason ("other" needs the note). The player is told why; the pending file is deleted.',
			errors: [...decided],
			request: galleryRejectBodySchema,
			response: galleryDecisionSchema,
			summary: "Reject a screenshot submission",
			tags,
		}),
		requireAccess("gallery"),
		staffLimit,
		idempotent(),
		validate("param", gallerySubmissionIdParamSchema),
		validate("json", galleryRejectBodySchema),
		async (c) => {
			const row = await rejectSubmission(
				staffActorOf(c),
				c.req.valid("param").id,
				c.req.valid("json")
			);
			return c.json({ submission: await adminRow(row) });
		}
	)
	.post(
		"/:id/take-down",
		describe({
			description:
				"The picture is hidden from the weare wall, or from its map's gallery (and is not the map's thumbnail anymore). A second call changes nothing.",
			errors: [
				{ code: "VALIDATION_ERROR", status: 400 },
				{ code: CODES.notFound, status: 404 },
				{ code: CODES.alreadyDecided, status: 409 },
			],
			response: galleryDecisionSchema,
			summary:
				"Take an accepted screenshot off the We Are Titan wall or out of its map's gallery",
			tags,
		}),
		requireAccess("gallery"),
		staffLimit,
		idempotent(),
		validate("param", gallerySubmissionIdParamSchema),
		async (c) => {
			const row = await takeDownSubmission(
				staffActorOf(c),
				c.req.valid("param").id
			);
			return c.json({ submission: await adminRow(row) });
		}
	)
	.get(
		"/bans",
		describe({
			response: galleryBansSchema,
			summary: "Players stopped from sending in screenshots",
			tags,
		}),
		requireAccess("gallery"),
		staffLimit,
		validate("query", noQuerySchema),
		async (c) => {
			c.header("Cache-Control", "private, no-store");
			return c.json(await listSubmitBans());
		}
	)
	.put(
		"/bans/:userId",
		describe({
			errors: [
				{ code: "VALIDATION_ERROR", status: 400 },
				{ code: "PLAYER_NOT_FOUND", status: 404 },
			],
			request: galleryBanBodySchema,
			response: galleryBanResultSchema,
			summary: "Stop a player from sending in screenshots",
			tags,
		}),
		requireAccess("gallery"),
		staffLimit,
		idempotent(),
		validate("param", galleryBanParamSchema),
		validate("json", galleryBanBodySchema),
		async (c) => {
			await banSubmitter(
				staffActorOf(c),
				c.req.valid("param").userId,
				c.req.valid("json").reason
			);
			return c.json({ banned: true });
		}
	)
	.delete(
		"/bans/:userId",
		describe({
			errors: [{ code: "VALIDATION_ERROR", status: 400 }],
			response: galleryBanResultSchema,
			summary: "Let a player send in screenshots again",
			tags,
		}),
		requireAccess("gallery"),
		staffLimit,
		idempotent(),
		validate("param", galleryBanParamSchema),
		async (c) => {
			await unbanSubmitter(staffActorOf(c), c.req.valid("param").userId);
			return c.json({ banned: false });
		}
	)
	.put(
		"/map-pictures/:key/thumbnail",
		describe({
			description:
				"The picture shows on the map's cards, in the server list and first on its page. The one chosen before stays in the gallery.",
			errors: [...thumbnailErrors],
			response: galleryThumbnailResultSchema,
			summary: "Make a picture of a map's gallery the map's thumbnail",
			tags,
		}),
		requireAccess("gallery"),
		staffLimit,
		idempotent(),
		validate("param", galleryPictureKeyParamSchema),
		async (c) =>
			c.json(await setMapThumbnail(staffActorOf(c), c.req.valid("param").key))
	)
	.delete(
		"/map-pictures/:key/thumbnail",
		describe({
			description:
				"The map gets its usual picture back. The screenshot stays in the gallery.",
			errors: [...thumbnailErrors],
			response: galleryThumbnailResultSchema,
			summary: "Stop using a picture as its map's thumbnail",
			tags,
		}),
		requireAccess("gallery"),
		staffLimit,
		idempotent(),
		validate("param", galleryPictureKeyParamSchema),
		async (c) =>
			c.json(await clearMapThumbnail(staffActorOf(c), c.req.valid("param").key))
	);

export const gallerySubmissionRoutes = new Hono<AppEnv>()
	.route("/admin", staffRoutes)
	.route("/admin", pictureTakeDownRoutes(staffLimit))
	.route("/", galleryVideoRoutes)
	.route("/", playerRoutes);
