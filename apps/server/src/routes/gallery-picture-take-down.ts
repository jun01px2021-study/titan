// Work package: gallery submissions, taking down any picture (#2062). Part of
// ./gallery-submissions.ts, so under /api/gallery/submissions/admin. The page
// of a report about a picture uses it: the picture may be from the archive,
// with no submission of its own.
//
//   POST /pictures/:set/:key/take-down   mod while the owner has not changed
//                                        "gallery" of staff-access (#498)
import { GALLERY_SUBMISSION_ERROR_CODES as CODES } from "@hype/contracts/gallery-submissions";
import {
	galleryPictureParamSchema,
	galleryPictureTakeDownSchema,
} from "@hype/contracts/gallery-submissions-schemas";
import { Hono, type MiddlewareHandler } from "hono";

import { type AppEnv, requireAccess, validate } from "../lib/http";
import { idempotent } from "../lib/idempotency";
import { describe } from "../lib/route-meta";
import { staffActorOf } from "../lib/staff-audit";
import { takeDownPicture } from "../services/gallery/picture-take-down";

/** `staffLimit`: the limit all staff routes of the submissions share. */
export const pictureTakeDownRoutes = (staffLimit: MiddlewareHandler<AppEnv>) =>
	new Hono<AppEnv>().post(
		"/pictures/:set/:key/take-down",
		describe({
			description:
				"The picture is hidden from its wall or its map's gallery (and is not the map's thumbnail anymore). One a player sent in is taken down with its submission. A second call changes nothing.",
			errors: [
				{ code: "VALIDATION_ERROR", status: 400 },
				{ code: CODES.pictureNotFound, status: 404 },
			],
			response: galleryPictureTakeDownSchema,
			summary: "Take a picture off its wall or out of its map's gallery",
			tags: ["gallery"],
		}),
		requireAccess("gallery"),
		staffLimit,
		idempotent(),
		validate("param", galleryPictureParamSchema),
		async (c) => {
			await takeDownPicture(staffActorOf(c), c.req.valid("param"));
			return c.json({ takenDown: true as const });
		}
	);
