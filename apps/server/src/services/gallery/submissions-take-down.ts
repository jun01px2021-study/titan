// Staff take an accepted screenshot off the We Are Titan wall, or out of its
// map's gallery (#1798). The picture is hidden, not deleted (./images.ts); the
// player's list says it was taken down.
import { GALLERY_SUBMISSION_ERROR_CODES as CODES } from "@hype/contracts/gallery-submissions";
import { GallerySubmissionModel } from "@hype/db";

import { triggerJobs } from "../../jobs/queue/store";
import { logStaffAction, type StaffActor } from "../admin/logs";
import { WEARE_PACK_JOB } from "../content/weare-rebuild";
import { hideGalleryImage } from "./images";
import { type SubmissionRow, submissionNotFound } from "./submissions";
import { GallerySubmissionError } from "./submissions-picture";
import { placeOf, wordsFor } from "./submissions-place";

const load = (id: string) =>
	GallerySubmissionModel.findOne({
		_id: id,
		storedAt: { $ne: null },
	}).lean<SubmissionRow>();

/** Takes accepted submission `id` down. A second click changes nothing. */
export async function takeDownSubmission(
	staff: StaffActor,
	id: string,
	now = new Date()
): Promise<SubmissionRow> {
	const row = await load(id);
	if (!row) {
		throw submissionNotFound();
	}
	if (!(row.status === "accepted" && row.galleryImageId)) {
		throw new GallerySubmissionError(
			409,
			CODES.alreadyDecided,
			"Only an accepted screenshot can be taken down."
		);
	}
	const imageId = row.galleryImageId;
	// Hidden first: a failure after it is put right by clicking again.
	await hideGalleryImage(String(imageId), String(staff.id));
	// Two players may have sent in the same picture: it is down for both.
	const { modifiedCount } = await GallerySubmissionModel.updateMany(
		{ galleryImageId: imageId, status: "accepted", takenDownAt: null },
		{ $set: { takenDownAt: now } }
	);
	if (modifiedCount > 0) {
		await logStaffAction(
			staff,
			`took screenshot submission ${id} by ${row.steamId ?? String(row.userId)} ${wordsFor(row).off} (${row.galleryKey})`
		);
		if (placeOf(row) === "wall") {
			// The picture pack of Titan Desktop drops it too.
			await triggerJobs([
				{ key: "take-down", name: WEARE_PACK_JOB, runAt: now },
			]);
		}
	}
	return (await load(id)) ?? row;
}
