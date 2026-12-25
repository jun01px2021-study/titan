// Work package: gallery submissions, videos (#1141). Part of
// ./gallery-submissions.ts, so under /api/gallery/submissions. Paths, limits
// and codes are @hype/contracts/gallery-videos; the work is in
// services/gallery/videos-*.
//
//   POST   /videos          start an upload, or take up the open one   signed in, not banned
//   POST   /videos/part     one part, its bytes as the body            its uploader
//   POST   /videos/finish   the still and the form (multipart)         its uploader
//   DELETE /videos/:id      stop an upload                             its uploader
//   GET    /:id/video       the video, in ranges                       uploader or staff
//
// Staff decide on a video with the routes of the screenshots.
import { GALLERY_SUBMISSION_ERROR_CODES } from "@hype/contracts/gallery-submissions";
import {
	gallerySubmissionIdParamSchema,
	gallerySubmissionSchema,
} from "@hype/contracts/gallery-submissions-schemas";
import {
	GALLERY_VIDEO_ERROR_CODES as CODES,
	GALLERY_VIDEO_FIELDS as FIELDS,
	GALLERY_VIDEO_LIMITS as LIMITS,
} from "@hype/contracts/gallery-videos";
import {
	galleryVideoFinishFormSchema,
	galleryVideoPartQuerySchema,
	galleryVideoStartSchema,
	galleryVideoStoppedSchema,
	galleryVideoUploadSchema,
} from "@hype/contracts/gallery-videos-schemas";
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
import { mayUse } from "../services/core/staff-access";
import { finishVideo } from "../services/gallery/videos-finish";
import {
	addVideoPart,
	startVideoUpload,
	stopVideoUpload,
} from "../services/gallery/videos-upload";
import {
	submissionVideo,
	WATCH_PIECE_BYTES,
	wholeVideo,
} from "../services/gallery/videos-watch";
import { assertNotBanned } from "./chat/context";
import { byteRange } from "./workshop/uploads";

const tags = ["gallery"];
const MINUTE_MS = 60_000;
const MIB = 1024 * 1024;
/** Joining the parts of a big file can take the bucket longer than usual. */
const FINISH_LEASE_MS = 2 * MINUTE_MS;

/** Per-account limits, by name, for the route tests. */
export const GALLERY_VIDEO_RATE_LIMITS = {
	/** Bursts; the daily cap (shared with screenshots) is in the service. */
	start: {
		key: "gallery.video-start",
		max: 10,
		store: "mongo",
		windowMs: 10 * MINUTE_MS,
	},
	/** A file of 1 GB is 205 parts; this leaves room for parts sent again. */
	part: {
		key: "gallery.video-part",
		max: 1200,
		store: "memory",
		windowMs: 60 * MINUTE_MS,
	},
	finish: {
		key: "gallery.video-finish",
		max: 10,
		store: "mongo",
		windowMs: 10 * MINUTE_MS,
	},
	stop: {
		key: "gallery.video-stop",
		max: 30,
		store: "memory",
		windowMs: MINUTE_MS,
	},
	watch: {
		key: "gallery.video-watch",
		max: 600,
		store: "memory",
		windowMs: MINUTE_MS,
	},
} as const;

export const galleryVideoRoutes = new Hono<AppEnv>()
	.post(
		"/videos",
		describe({
			description: `An mp4 of at most ${LIMITS.uploadBytes / MIB / 1024} GB for the We Are Titan wall. Answers the id to send the parts to, and the parts that are here already: the same file again takes up the open upload. Another file takes its place, as one upload per player is open at a time. Nobody sends a part for ${LIMITS.idleHours} hours: it is thrown away.`,
			errors: [
				{ code: "VALIDATION_ERROR", status: 400 },
				{ code: GALLERY_SUBMISSION_ERROR_CODES.banned, status: 403 },
				{ code: CODES.busy, status: 409 },
				{ code: CODES.tooLarge, status: 413 },
				{ code: GALLERY_SUBMISSION_ERROR_CODES.dailyLimit, status: 429 },
				{ code: CODES.closed, status: 503 },
			],
			request: galleryVideoStartSchema,
			response: galleryVideoUploadSchema,
			summary: "Start sending a video in for the We Are Titan wall",
			tags,
		}),
		requireUser,
		rateLimit(GALLERY_VIDEO_RATE_LIMITS.start),
		idempotent(),
		validate("json", galleryVideoStartSchema),
		async (c) => {
			assertNotBanned(c);
			return c.json(
				await startVideoUpload(currentUser(c).id, c.req.valid("json"))
			);
		}
	)
	.post(
		"/videos/part",
		describe({
			description: `The body is the part itself: ${LIMITS.partBytes / MIB} MiB, only the last one is smaller. Parts count from 1 and go in any order. Sent again, a part replaces itself.`,
			errors: [
				{ code: "VALIDATION_ERROR", status: 400 },
				{ code: CODES.partSize, status: 400 },
				{ code: CODES.uploadGone, status: 404 },
				{ code: CODES.notAVideo, status: 415 },
				{ code: CODES.closed, status: 503 },
			],
			response: galleryVideoUploadSchema,
			summary: "Send one part of a video",
			tags,
		}),
		requireUser,
		rateLimit(GALLERY_VIDEO_RATE_LIMITS.part),
		validate("query", galleryVideoPartQuerySchema),
		async (c) => {
			assertNotBanned(c);
			return c.json(
				await addVideoPart(
					currentUser(c).id,
					c.req.valid("query"),
					new Uint8Array(await c.req.arrayBuffer())
				)
			);
		}
	)
	.post(
		"/videos/finish",
		describe({
			description: `Once every part is here. Multipart: "${FIELDS.upload}" (the id), "${FIELDS.file}" (a still of the video, with the checks of a screenshot), "${FIELDS.year}", "${FIELDS.caption}" and "${FIELDS.map}" (optional), "${FIELDS.own}"=true, "${FIELDS.showName}"=false to stay unnamed. The stored file is measured and read: an mp4 with a video track. It waits privately until staff decide, and counts toward the same daily limit as screenshots. Asked again, it answers the same submission.`,
			errors: [
				{ code: "VALIDATION_ERROR", status: 400 },
				{ code: GALLERY_SUBMISSION_ERROR_CODES.banned, status: 403 },
				{ code: CODES.uploadGone, status: 404 },
				{ code: CODES.busy, status: 409 },
				{ code: CODES.duplicate, status: 409 },
				{ code: CODES.incomplete, status: 409 },
				{ code: CODES.tooLarge, status: 413 },
				{ code: GALLERY_SUBMISSION_ERROR_CODES.tooLarge, status: 413 },
				{ code: CODES.notAVideo, status: 415 },
				{ code: GALLERY_SUBMISSION_ERROR_CODES.notAPicture, status: 415 },
				{ code: GALLERY_SUBMISSION_ERROR_CODES.animated, status: 422 },
				{ code: GALLERY_SUBMISSION_ERROR_CODES.dimensions, status: 422 },
				{ code: GALLERY_SUBMISSION_ERROR_CODES.tooSmall, status: 422 },
				{ code: GALLERY_SUBMISSION_ERROR_CODES.unreadable, status: 422 },
				{ code: GALLERY_SUBMISSION_ERROR_CODES.dailyLimit, status: 429 },
				{ code: CODES.closed, status: 503 },
			],
			request: z.object({
				[FIELDS.caption]: z.string().optional(),
				[FIELDS.file]: z
					.string()
					.describe("A still of the video (multipart/form-data)"),
				[FIELDS.map]: z.string().optional(),
				[FIELDS.own]: z.literal("true"),
				[FIELDS.showName]: z.enum(["true", "false"]).optional(),
				[FIELDS.upload]: z.string(),
				[FIELDS.year]: z.string(),
			}),
			response: gallerySubmissionSchema,
			status: 201,
			summary: "Finish a video and send it to staff for review",
			tags,
		}),
		requireUser,
		rateLimit(GALLERY_VIDEO_RATE_LIMITS.finish),
		idempotent({ leaseMs: FINISH_LEASE_MS }),
		validate("form", galleryVideoFinishFormSchema),
		async (c) => {
			assertNotBanned(c);
			const form = c.req.valid("form");
			const user = currentUser(c);
			const submission = await finishVideo(
				{ id: user.id, steamId: (user.steamId as string | null) ?? null },
				{
					caption: form[FIELDS.caption],
					map: form[FIELDS.map],
					showName: form[FIELDS.showName],
					still: new Uint8Array(await form[FIELDS.file].arrayBuffer()),
					upload: form[FIELDS.upload],
					year: form[FIELDS.year],
				}
			);
			return c.json(submission, 201);
		}
	)
	.delete(
		"/videos/:id",
		describe({
			description:
				"What was sent so far is deleted. An upload that is gone already is fine.",
			errors: [
				{ code: "VALIDATION_ERROR", status: 400 },
				{ code: CODES.busy, status: 409 },
			],
			response: galleryVideoStoppedSchema,
			summary: "Stop your upload of a video",
			tags,
		}),
		requireUser,
		rateLimit(GALLERY_VIDEO_RATE_LIMITS.stop),
		idempotent(),
		validate("param", gallerySubmissionIdParamSchema),
		async (c) => {
			await stopVideoUpload(currentUser(c).id, c.req.valid("param").id);
			return c.json({ stopped: true as const });
		}
	)
	.get(
		"/:id/video",
		describe({
			contentType: "video/mp4",
			description: `Only the uploader and staff. Waiting for staff: the kept file, at most ${WATCH_PIECE_BYTES / MIB} MiB per range. Accepted: a redirect to the public file.`,
			errors: [
				{ code: GALLERY_SUBMISSION_ERROR_CODES.notFound, status: 404 },
				{ code: CODES.range, status: 416 },
			],
			summary: "The video of a submission",
			tags,
		}),
		requireUser,
		rateLimit(GALLERY_VIDEO_RATE_LIMITS.watch),
		validate("param", gallerySubmissionIdParamSchema),
		async (c) => {
			const user = currentUser(c);
			const video = await submissionVideo(c.req.valid("param").id, {
				id: user.id,
				staff: await mayUse(user.role, "gallery"),
			});
			const gone = () =>
				c.json(
					{
						error: {
							code: GALLERY_SUBMISSION_ERROR_CODES.notFound,
							message: "No such video.",
						},
					},
					404
				);
			// Asked again on every use: access ends when staff turn it down.
			c.header("Cache-Control", "private, no-store");
			c.header("Vary", "Cookie");
			if (!video) {
				return gone();
			}
			if (video.kind === "redirect") {
				return c.redirect(video.url, 302);
			}
			const asked = c.req.header("range");
			const range = asked ? byteRange(asked, video.size) : null;
			if (asked && !range) {
				c.header("Content-Range", `bytes */${video.size}`);
				return c.json(
					{ error: { code: CODES.range, message: "No such part of it." } },
					416
				);
			}
			const end = range
				? Math.min(range.end, range.start + WATCH_PIECE_BYTES - 1)
				: 0;
			const bytes = range ? await video.read(range.start, end) : null;
			if (range && !bytes) {
				return gone();
			}
			c.header("Accept-Ranges", "bytes");
			c.header("Content-Type", "video/mp4");
			c.header("X-Content-Type-Options", "nosniff");
			c.header("Content-Disposition", 'inline; filename="video.mp4"');
			if (range && bytes) {
				c.header("Content-Range", `bytes ${range.start}-${end}/${video.size}`);
				return c.body(bytes, 206);
			}
			return c.body(wholeVideo(video), 200);
		}
	);
