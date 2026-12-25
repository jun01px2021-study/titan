// The end of a video upload (#1141): the bucket puts the parts together, the
// file is read to see that it is an mp4 with a video in it, its still gets the
// checks of a screenshot, and the two wait for staff as one submission with
// the id of the upload. Every step can run again: a finish whose answer got
// lost is answered with the submission it made.
import { createHash } from "node:crypto";

import {
	GALLERY_SUBMISSION_ERROR_CODES,
	GALLERY_SUBMISSION_LIMITS,
} from "@hype/contracts/gallery-submissions";
import type { GallerySubmission } from "@hype/contracts/gallery-submissions-schemas";
import {
	GALLERY_VIDEO_ERROR_CODES as CODES,
	GALLERY_VIDEO_LIMITS as LIMITS,
	videoPartCount,
} from "@hype/contracts/gallery-videos";
import {
	GalleryImageModel,
	GallerySubmissionModel,
	GalleryVideoUploadModel,
} from "@hype/db";

import { galleryKeyOf } from "./images";
import {
	assertMaySend,
	countToday,
	dailyLimit,
	type SubmissionRow,
	type SubmitInput,
	type Submitter,
	toSubmissionDto,
} from "./submissions";
import { alertNewSubmission } from "./submissions-alert";
import {
	GallerySubmissionError,
	prepareScreenshot,
	steamShotTime,
} from "./submissions-picture";
import { pendingKey } from "./submissions-storage";
import { type Mp4Info, readMp4 } from "./videos-mp4";
import { pendingVideoKey, type VideoStore } from "./videos-storage";
import {
	claimVideoUpload,
	dropVideoUpload,
	openVideoStores,
	releaseVideoUpload,
	type VideoUploadRow,
	videoRefusal,
} from "./videos-upload";

export interface FinishVideoInput
	extends Pick<SubmitInput, "caption" | "map" | "showName" | "year"> {
	/** The still, checked and cleaned like a screenshot. */
	still: Uint8Array;
	/** Id of the upload. */
	upload: string;
}

const duplicate = () =>
	new GallerySubmissionError(
		409,
		CODES.duplicate,
		"You already sent in this video, or it is on the wall already."
	);

/** The parts from first to last; throws while one is missing. */
function wholeFile(row: VideoUploadRow): VideoUploadRow["parts"] {
	const parts = row.parts.toSorted((a, b) => a.number - b.number);
	const whole =
		parts.length === videoPartCount(row.size) &&
		parts.every((part, at) => part.number === at + 1);
	if (!whole) {
		throw videoRefusal.incomplete();
	}
	return parts;
}

/** What tells this file from any other: its parts are always cut the same. */
const contentHash = (parts: VideoUploadRow["parts"]): string =>
	createHash("sha256")
		.update(parts.map((part) => part.sha256).join(""))
		.digest("hex");

/** The parts become one file. A finish that is tried again finds it made. */
async function assemble(
	videos: VideoStore,
	row: VideoUploadRow,
	parts: VideoUploadRow["parts"]
): Promise<void> {
	if (row.assembledAt) {
		return;
	}
	const key = pendingVideoKey(String(row._id));
	try {
		await videos.join(
			key,
			row.uploadId,
			parts.map((part) => part.etag)
		);
	} catch (error) {
		// The bucket may have done it and only its answer got lost.
		if ((await videos.size(key)) !== row.size) {
			throw error;
		}
	}
	await GalleryVideoUploadModel.updateOne(
		{ _id: row._id },
		{ $set: { assembledAt: new Date() } }
	);
}

/** Counts and reads the stored file; throws when it is not one we take. */
async function checkStored(
	videos: VideoStore,
	row: VideoUploadRow
): Promise<Mp4Info> {
	const key = pendingVideoKey(String(row._id));
	const size = await videos.size(key);
	if (size !== null && size > LIMITS.uploadBytes) {
		throw videoRefusal.tooLarge();
	}
	if (size !== row.size) {
		throw videoRefusal.uploadGone();
	}
	const info = await readMp4(
		async (start, length) =>
			(await videos.read(key, start, start + length - 1)) ?? new Uint8Array(),
		size
	);
	if (!info) {
		throw videoRefusal.notAVideo();
	}
	return info;
}

/** Whether they sent this very video already, or it is on the wall. */
async function isKnown(userId: string, sha256: string, key: string) {
	const [sent, onWall] = await Promise.all([
		GallerySubmissionModel.exists({
			sha256,
			status: { $ne: "rejected" },
			storedAt: { $ne: null },
			userId,
		}),
		GalleryImageModel.exists({ key, set: "weare" }),
	]);
	return Boolean(sent || onWall);
}

/** Refusals after which the file is of no more use. */
const DEAD = new Set<string>([
	CODES.duplicate,
	CODES.notAVideo,
	CODES.tooLarge,
	CODES.uploadGone,
	GALLERY_SUBMISSION_ERROR_CODES.banned,
]);

async function keepVideo(
	user: Submitter,
	row: VideoUploadRow,
	input: FinishVideoInput,
	now: Date
): Promise<SubmissionRow> {
	const { stores, videos } = openVideoStores();
	await assertMaySend(user.id, now);
	const parts = wholeFile(row);
	const still = await prepareScreenshot(input.still);
	const sha256 = contentHash(parts);
	// Of the video, not the still: two videos can start with the same picture.
	const galleryKey = galleryKeyOf(new TextEncoder().encode(sha256));
	if (await isKnown(user.id, sha256, galleryKey)) {
		throw duplicate();
	}
	await assemble(videos, row, parts);
	const { seconds } = await checkStored(videos, row);
	const { _id } = row;
	// Left by a finish the server stopped in.
	await GallerySubmissionModel.deleteOne({ _id, storedAt: null });
	await GallerySubmissionModel.create({
		_id,
		bytes: still.webp.length,
		caption: input.caption,
		fileName: row.fileName,
		galleryKey,
		height: still.height,
		map: input.map,
		place: "wall",
		sha256,
		showName: input.showName !== false,
		status: "pending",
		steamId: user.steamId ?? undefined,
		takenAt: steamShotTime(row.fileName, now) ?? now,
		userId: user.id,
		video: { bytes: row.size, ...(seconds === null ? {} : { seconds }) },
		width: still.width,
		year: input.year,
	});
	try {
		// Counted again with this one in, as for a screenshot.
		if ((await countToday(user.id, now)) > GALLERY_SUBMISSION_LIMITS.perDay) {
			throw dailyLimit();
		}
		await stores.pending.put(pendingKey(String(_id)), still.webp, {
			contentType: "image/webp",
		});
	} catch (error) {
		await GallerySubmissionModel.deleteOne({ _id });
		throw error;
	}
	const stored = await GallerySubmissionModel.findOneAndUpdate(
		{ _id },
		{ $set: { storedAt: new Date() } },
		{ returnDocument: "after" }
	).lean<SubmissionRow>();
	if (!stored) {
		throw videoRefusal.uploadGone();
	}
	return stored;
}

/** Sends a video in once its parts are here. Throws when refused. */
export async function finishVideo(
	user: Submitter,
	input: FinishVideoInput,
	now = new Date()
): Promise<GallerySubmission> {
	openVideoStores();
	const theirs = { _id: input.upload, userId: user.id };
	const sent = await GallerySubmissionModel.findOne({
		...theirs,
		storedAt: { $ne: null },
	}).lean<SubmissionRow>();
	if (sent) {
		await GalleryVideoUploadModel.deleteOne(theirs);
		return toSubmissionDto(sent);
	}
	const row = await claimVideoUpload(theirs, now);
	if (!row) {
		throw (await GalleryVideoUploadModel.exists(theirs))
			? videoRefusal.busy()
			: videoRefusal.uploadGone();
	}
	let stored: SubmissionRow;
	try {
		stored = await keepVideo(user, row, input, now);
	} catch (error) {
		// The clean-up gets what fails to go now.
		const dead =
			error instanceof GallerySubmissionError && DEAD.has(error.code);
		await (dead ? dropVideoUpload(row) : releaseVideoUpload(row)).catch(
			() => undefined
		);
		throw error;
	}
	await GalleryVideoUploadModel.deleteOne({ _id: row._id });
	const submission = toSubmissionDto(stored);
	await alertNewSubmission(submission, user.id);
	return submission;
}
