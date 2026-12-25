/**
 * The browser's side of a video for the photo wall (#1141,
 * `@hype/contracts/gallery-videos`): a check before anything is sent, the
 * file in parts, then its still and the form. The server knows which parts it
 * has, so the same file chosen again goes on where it stopped, also after a
 * reload.
 */
import type { GallerySubmission } from "@hype/contracts/gallery-submissions-schemas";
import {
	GALLERY_VIDEO_ERROR_CODES as CODES,
	GALLERY_VIDEO_FIELDS as FIELDS,
	GALLERY_VIDEO_FINISH_PATH,
	GALLERY_VIDEO_PART_PATH,
	GALLERY_VIDEO_TYPE,
	GALLERY_VIDEOS_PATH,
	GALLERY_VIDEO_LIMITS as LIMITS,
	videoPartCount,
	videoPartSize,
} from "@hype/contracts/gallery-videos";
import type { GalleryVideoUpload } from "@hype/contracts/gallery-videos-schemas";
import { fetchWithTimeout } from "@hype/contracts/http-client";
import { IDEMPOTENCY_HEADER } from "@hype/contracts/idempotency";

import {
	retryDelay,
	sendParts,
	type UploadPart,
	type UploadProgress,
	uploadProgress,
	waitFor,
} from "@/components/servers/admin/map-adds/upload-plan";
import {
	ApiError,
	api,
	newIdempotencyKey,
	parseApiResponse,
	withQuery,
} from "@/lib/api-client";
import { sendWithProgress } from "@/lib/upload-request";

import type { ScreenshotToSend } from "./submissions";

const GB = 1024 ** 3;
/** Three parts of 5 MiB at once over a slow line take minutes. */
const PART_TIMEOUT_MS = 5 * 60_000;
/** The bucket puts the parts together, then the server reads the file. */
const FINISH_TIMEOUT_MS = 180_000;
/** Sending 1 GB takes long enough to lose the connection for a while. */
const VIDEO_TRIES = 12;
/** The finish may be asked ten times in ten minutes. */
const BUSY_WAIT_MS = 15_000;
const MP4_NAME = /\.mp4$/i;

/** What the form says about videos, under the rules of a picture. */
export const VIDEO_RULES = [
	`Or a short mp4 video, up to ${LIMITS.uploadBytes / GB} GB`,
	`If a video stops on its way, choose the same file again within ${LIMITS.idleHours} hours and it goes on`,
];

/** Any video, so that one of another type gets the right answer. */
export const isVideoFile = (file: Pick<File, "name" | "type">): boolean =>
	file.type.startsWith("video/") || MP4_NAME.test(file.name);

/** Why a video cannot be sent, or null. The server reads the file itself. */
export function videoProblem(
	file: Pick<File, "name" | "size" | "type">
): string | null {
	if (
		file.type ? file.type !== GALLERY_VIDEO_TYPE : !MP4_NAME.test(file.name)
	) {
		return "Use an mp4 video.";
	}
	if (file.size === 0) {
		return "This file is empty.";
	}
	if (file.size > LIMITS.uploadBytes) {
		return `This video is too large. The limit is ${LIMITS.uploadBytes / GB} GB.`;
	}
	return null;
}

/** Every part of a video of `size` bytes, counted from 1. */
export function videoParts(size: number): UploadPart[] {
	return Array.from({ length: videoPartCount(size) }, (_, at) => {
		const part = at + 1;
		const start = at * LIMITS.partBytes;
		const bytes = videoPartSize(size, part);
		return {
			end: start + bytes,
			file: "",
			key: String(part),
			part,
			size: bytes,
			start,
		};
	});
}

/**
 * How long to wait before the finish is asked again; null when that cannot
 * help. An answer that got lost may have left the first one still at work.
 */
export function finishDelay(error: unknown, tries: number): number | null {
	const busy = error instanceof ApiError && error.code === CODES.busy;
	return busy && tries < VIDEO_TRIES
		? BUSY_WAIT_MS
		: retryDelay(error, tries, VIDEO_TRIES);
}

/** Waits `ms`, and for the connection when the browser says there is none. */
async function waitOnline(ms: number, signal: AbortSignal): Promise<void> {
	await waitFor(ms, signal);
	if (navigator.onLine) {
		return;
	}
	await new Promise<void>((resolve, reject) => {
		const done = () => {
			window.removeEventListener("online", done);
			signal.removeEventListener("abort", done);
			if (signal.aborted) {
				reject(signal.reason);
			} else {
				resolve();
			}
		};
		window.addEventListener("online", done);
		signal.addEventListener("abort", done);
	});
}

export type VideoToSend = Omit<ScreenshotToSend, "place"> & {
	/** The picture of it that hangs on the wall. */
	still: File;
};

export interface VideoSteps {
	/** Every part is there; the server looks at the file. */
	onChecking: () => void;
	onProgress: (progress: UploadProgress) => void;
	/** The upload has an id, new or taken up again. */
	onStarted: (id: string) => void;
	signal: AbortSignal;
}

async function sendVideoParts(
	file: File,
	{ got, id }: GalleryVideoUpload,
	{ onProgress, signal }: VideoSteps
): Promise<void> {
	const parts = videoParts(file.size);
	const sent = new Map(got.map((part) => [String(part), 1]));
	const missing = parts.filter(({ key }) => !sent.has(key));
	const tell = (key: string, fraction: number) => {
		sent.set(key, fraction);
		if (!signal.aborted) {
			onProgress(uploadProgress(parts, sent));
		}
	};
	onProgress(uploadProgress(parts, sent));
	await sendParts({
		onDone: ({ key }) => tell(key, 1),
		onRetry: ({ key }) => tell(key, 0),
		parts: missing,
		send: async ({ end, key, part, start }, stopped) => {
			const response = await fetchWithTimeout(
				sendWithProgress((fraction) => tell(key, fraction)),
				withQuery(GALLERY_VIDEO_PART_PATH, { part, upload: id }),
				{
					body: file.slice(start, end),
					headers: {
						Accept: "application/json",
						"Content-Type": "application/octet-stream",
					},
					method: "POST",
					signal: stopped,
				},
				PART_TIMEOUT_MS
			);
			await parseApiResponse<GalleryVideoUpload>(response);
		},
		signal,
		tries: VIDEO_TRIES,
		wait: waitOnline,
	});
}

function finishForm(
	upload: string,
	{ caption, map, showName, still, year }: VideoToSend
): FormData {
	const body = new FormData();
	body.set(FIELDS.upload, upload);
	body.set(FIELDS.file, still);
	body.set(FIELDS.own, "true");
	body.set(FIELDS.showName, String(showName));
	body.set(FIELDS.year, String(year));
	if (caption.trim()) {
		body.set(FIELDS.caption, caption.trim());
	}
	if (map) {
		body.set(FIELDS.map, map);
	}
	return body;
}

/** Asks for the end of the upload. Asked again, it answers the same one. */
async function finish(
	body: FormData,
	signal: AbortSignal,
	tries = 1
): Promise<GallerySubmission> {
	try {
		const response = await fetchWithTimeout(
			fetch,
			GALLERY_VIDEO_FINISH_PATH,
			{
				body,
				credentials: "include",
				headers: {
					Accept: "application/json",
					[IDEMPOTENCY_HEADER]: newIdempotencyKey(),
				},
				method: "POST",
				signal,
			},
			FINISH_TIMEOUT_MS
		);
		return await parseApiResponse<GallerySubmission>(response);
	} catch (error) {
		signal.throwIfAborted();
		const delay = finishDelay(error, tries);
		if (delay === null) {
			throw error;
		}
		await waitOnline(delay, signal);
		return await finish(body, signal, tries + 1);
	}
}

/** Sends a video for review: only the parts the server does not have yet. */
export async function sendVideo(
	video: VideoToSend,
	steps: VideoSteps
): Promise<GallerySubmission> {
	const { file } = video;
	const upload = await api.post<GalleryVideoUpload>(GALLERY_VIDEOS_PATH, {
		fileName: file.name.slice(-200),
		modified: file.lastModified,
		size: file.size,
	});
	steps.onStarted(upload.id);
	steps.signal.throwIfAborted();
	await sendVideoParts(file, upload, steps);
	steps.onChecking();
	return await finish(finishForm(upload.id, video), steps.signal);
}

/** Stops an upload for good: what was sent is deleted. */
export const dropVideo = (id: string) =>
	api.delete<{ stopped: true }>(
		`${GALLERY_VIDEOS_PATH}/${encodeURIComponent(id)}`
	);
