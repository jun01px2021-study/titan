"use client";

import type { MediaUpload } from "@hype/contracts/media-uploads";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { saveBlob } from "@/lib/file-downloads";
import {
	mediaUploadStatusQuery,
	removeUpload,
	uploadErrorText,
	uploadPicture,
} from "@/lib/media-upload";
import { PictureError } from "@/lib/picture-error";

const MAKE_FAILED =
	"The file could not be made. Try again, or try a shorter cut.";

export type SaveState =
	| { message: string; step: "failed" }
	/** `progress` is 0 to 1. */
	| { progress: number; step: "making" | "sending" }
	| { step: "idle" };

export interface MakeTools {
	onProgress: (fraction: number) => void;
	signal: AbortSignal;
}

/** Makes the studio's files, in the order they are uploaded. */
export type MakeFiles = (tools: MakeTools) => Promise<File[]>;

const IDLE: SaveState = { step: "idle" };

/** Sends the files; takes back the ones that arrived when one fails. */
async function sendAll(
	files: readonly File[],
	{ onProgress, signal }: MakeTools
): Promise<string[]> {
	const sent: MediaUpload[] = [];
	try {
		for (const file of files) {
			const done = sent.length;
			sent.push(
				// biome-ignore lint/performance/noAwaitInLoops: one upload at a time, so progress is one bar
				await uploadPicture(file, {
					onProgress: (part) => onProgress((done + part) / files.length),
					signal,
				})
			);
		}
		signal.throwIfAborted();
	} catch (error) {
		for (const { id } of sent) {
			removeUpload(id).catch(() => undefined);
		}
		throw error;
	}
	return sent.map(({ url }) => url);
}

/** Making a file and sending it through the site's picture uploads, or saving
 * it to the player's device. One at a time; closing the studio stops it. */
export function useStudioSave() {
	const status = useQuery(mediaUploadStatusQuery);
	const [state, setState] = useState<SaveState>(IDLE);
	const running = useRef<AbortController | null>(null);

	useEffect(() => () => running.current?.abort(), []);

	const stop = () => {
		running.current?.abort();
		running.current = null;
		setState(IDLE);
	};

	const run = async (
		make: MakeFiles,
		then: (files: File[], tools: MakeTools) => Promise<void> | void
	) => {
		if (running.current) {
			return;
		}
		const control = new AbortController();
		const { signal } = control;
		running.current = control;
		let step: "making" | "sending" = "making";
		const onProgress = (progress: number) => {
			if (!signal.aborted) {
				setState({ progress, step });
			}
		};
		onProgress(0);
		let end = IDLE;
		try {
			const files = await make({ onProgress, signal });
			signal.throwIfAborted();
			step = "sending";
			await then(files, { onProgress, signal });
		} catch (error) {
			const making =
				error instanceof PictureError ? error.message : MAKE_FAILED;
			end = {
				message: step === "sending" ? uploadErrorText(error) : making,
				step: "failed",
			};
		}
		if (!signal.aborted) {
			running.current = null;
			setState(end);
		}
	};

	return {
		busy: state.step === "making" || state.step === "sending",
		/** The files on the player's device. */
		keep: (make: MakeFiles) =>
			run(make, (files) => {
				for (const file of files) {
					saveBlob(file, file.name);
				}
			}),
		/** The files uploaded; `done` gets their addresses in order. */
		send: (make: MakeFiles, done: (urls: string[]) => void) =>
			run(make, async (files, tools) => {
				tools.onProgress(0);
				done(await sendAll(files, tools));
			}),
		state,
		stop,
		/** Null while the site says whether it takes uploads. */
		uploads: status.isPending ? null : status.data?.enabled === true,
	};
}

export type StudioSave = ReturnType<typeof useStudioSave>;
