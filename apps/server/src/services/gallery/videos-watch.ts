// Watching a sent-in video (#1141). While it waits, only its uploader and
// staff get it, through this server and never from a public address: in short
// ranges, as a player asks for them, so no request holds more than one piece
// in memory. Accepted, it is the public file beside its still.
import { GallerySubmissionModel, mongoose } from "@hype/db";

import type { BucketBytes } from "../../lib/bucket-request";
import { galleryVideoKey } from "./images";
import type { SubmissionRow } from "./submissions";
import { submissionStores } from "./submissions-storage";
import { pendingVideoKey, videoStore } from "./videos-storage";

/** The most one answer carries; players ask for the next piece themselves. */
export const WATCH_PIECE_BYTES = 4 * 1024 * 1024;

export type WatchedVideo =
	| { kind: "redirect"; url: string }
	| {
			kind: "file";
			/** Bytes `start` to `end` (both included); null when it is gone. */
			read: (start: number, end: number) => Promise<BucketBytes | null>;
			size: number;
	  };

/**
 * The video of submission `id` for its uploader or staff; null for anyone
 * else, the same as for one that does not exist.
 */
export async function submissionVideo(
	id: string,
	viewer: { id: string; staff: boolean }
): Promise<WatchedVideo | null> {
	const stores = submissionStores();
	const videos = videoStore();
	if (!(stores && videos && mongoose.Types.ObjectId.isValid(id))) {
		return null;
	}
	const row = await GallerySubmissionModel.findById(id).lean<SubmissionRow>();
	const mayWatch = viewer.staff || String(row?.userId) === viewer.id;
	if (!(row?.storedAt && row.video && mayWatch)) {
		return null;
	}
	if (row.status === "accepted") {
		const url = stores.mediaUrl(galleryVideoKey(row.galleryKey));
		return url ? { kind: "redirect", url } : null;
	}
	// A turned down video is deleted, and a waiting one after seven days.
	const key = pendingVideoKey(id);
	const size = await videos.size(key);
	return size === null
		? null
		: {
				kind: "file",
				read: (start, end) => videos.read(key, start, end),
				size,
			};
}

/** The whole file for a client that asked for no range, piece by piece. */
export function wholeVideo({
	read,
	size,
}: Extract<WatchedVideo, { kind: "file" }>): ReadableStream<Uint8Array> {
	let at = 0;
	return new ReadableStream<Uint8Array>({
		async pull(controller) {
			const end = Math.min(at + WATCH_PIECE_BYTES, size) - 1;
			const bytes = await read(at, end);
			if (!bytes) {
				controller.error(new Error("The video is gone"));
				return;
			}
			controller.enqueue(bytes);
			at = end + 1;
			if (at >= size) {
				controller.close();
			}
		},
	});
}
