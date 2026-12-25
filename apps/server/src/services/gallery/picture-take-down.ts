// Staff take any picture off its wall or out of its map's gallery, by its set
// and key (#2062): from a report of it. One a player sent in goes the way of
// the staff queue (./submissions-take-down.ts), so their list says so; one of
// the archive has no submission, and only its row is hidden.
import type { GalleryPictureRef } from "@hype/contracts/gallery-picture-report";
import { GALLERY_SUBMISSION_ERROR_CODES as CODES } from "@hype/contracts/gallery-submissions";
import {
	GalleryImageModel,
	GallerySubmissionModel,
	type mongoose,
} from "@hype/db";

import { triggerJobs } from "../../jobs/queue/store";
import { logStaffAction, type StaffActor } from "../admin/logs";
import { WEARE_PACK_JOB } from "../content/weare-rebuild";
import { hideGalleryImage } from "./images";
import { GallerySubmissionError } from "./submissions-picture";
import { takeDownSubmission } from "./submissions-take-down";

interface Row {
	_id: mongoose.Types.ObjectId;
	map?: string | null;
}

/** For the staff log: "took gallery picture <key> <off>". */
function offOf(set: GalleryPictureRef["set"], map: string | null | undefined) {
	if (set === "maps") {
		return map ? `out of the gallery of ${map}` : "out of its map's gallery";
	}
	return `off the ${set} wall`;
}

/** Takes a picture down. A second click changes nothing. */
export async function takeDownPicture(
	staff: StaffActor,
	{ key, set }: GalleryPictureRef,
	now = new Date()
): Promise<void> {
	const image = await GalleryImageModel.findOne(
		{ key, set },
		{ map: 1 }
	).lean<Row | null>();
	if (!image) {
		throw new GallerySubmissionError(
			404,
			CODES.pictureNotFound,
			"There is no such picture."
		);
	}
	const sent = await GallerySubmissionModel.findOne(
		{
			galleryImageId: image._id,
			status: "accepted",
			storedAt: { $ne: null },
			takenDownAt: null,
		},
		{ _id: 1 }
	).lean<Row | null>();
	if (sent) {
		await takeDownSubmission(staff, String(sent._id), now);
		return;
	}
	if (!(await hideGalleryImage(String(image._id), String(staff.id)))) {
		return;
	}
	await logStaffAction(
		staff,
		`took gallery picture ${key} ${offOf(set, image.map)}`
	);
	if (set === "weare") {
		// The picture pack of Titan Desktop drops it too.
		await triggerJobs([{ key: "take-down", name: WEARE_PACK_JOB, runAt: now }]);
	}
}
