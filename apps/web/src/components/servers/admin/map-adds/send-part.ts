"use client";

import {
	fetchWithTimeout,
	RequestTimeoutError,
} from "@hype/contracts/http-client";
import { IDEMPOTENCY_HEADER } from "@hype/contracts/idempotency";

import {
	ApiError,
	newIdempotencyKey,
	parseApiResponse,
} from "@/lib/api-client";
import { sendWithProgress } from "@/lib/upload-request";

import type { UploadPart } from "./upload-plan";

/** Three parts of 8 MiB at once over a slow line take minutes. */
const PART_TIMEOUT_MS = 5 * 60_000;

/** Sends one part of a file; `onSent` gets how much of it went out, 0 to 1. */
export async function sendPart({
	file,
	onSent,
	part,
	signal,
	url,
}: {
	file: File;
	onSent: (fraction: number) => void;
	part: UploadPart;
	signal: AbortSignal;
	/** Where this part goes. */
	url: string;
}): Promise<void> {
	const response = await fetchWithTimeout(
		sendWithProgress(onSent),
		url,
		{
			body: file.slice(part.start, part.end),
			headers: {
				Accept: "application/json",
				"Content-Type": "application/octet-stream",
				[IDEMPOTENCY_HEADER]: newIdempotencyKey(),
			},
			method: "POST",
			signal,
		},
		PART_TIMEOUT_MS
	);
	await parseApiResponse<{ got: number[] }>(response);
}

/** Why an upload stopped, in words: the API's own reason when it gave one. */
export function uploadProblem(error: unknown): string {
	if (error instanceof ApiError && !error.code.startsWith("HTTP_")) {
		return error.message;
	}
	if (error instanceof RequestTimeoutError) {
		return "The connection is too slow or was lost.";
	}
	return "The connection was lost, or a file changed on your disk.";
}
