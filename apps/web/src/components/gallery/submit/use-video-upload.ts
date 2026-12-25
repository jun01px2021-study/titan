"use client";

import { useEffect, useRef, useState } from "react";

import type { UploadProgress } from "@/components/servers/admin/map-adds/upload-plan";
import { attemptFinished, errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import { dropVideo, sendVideo, type VideoToSend } from "./videos";

export interface VideoUploadState extends UploadProgress {
	/** paused: stopped on its way, and what was sent is still there. */
	phase: "checking" | "idle" | "paused" | "sending";
}

const IDLE: VideoUploadState = { percent: 0, phase: "idle", sent: 0, total: 0 };

/**
 * One video on its way to the server. Stopped or cut off, the same video sent
 * again goes on where it was.
 */
export function useVideoUpload() {
	const [state, setState] = useState<VideoUploadState>(IDLE);
	const controller = useRef<AbortController | null>(null);
	const upload = useRef("");
	useEffect(() => () => controller.current?.abort(), []);

	const send = async (video: VideoToSend) => {
		const current = new AbortController();
		controller.current = current;
		// Taken up again it starts from what is there, not from 0%.
		setState((old) => ({
			...(old.phase === "paused" ? old : IDLE),
			phase: "sending",
			total: video.file.size,
		}));
		try {
			const submission = await sendVideo(video, {
				onChecking: () => setState((old) => ({ ...old, phase: "checking" })),
				onProgress: (progress) => setState({ ...progress, phase: "sending" }),
				onStarted: (id) => {
					upload.current = id;
				},
				signal: current.signal,
			});
			upload.current = "";
			setState(IDLE);
			return submission;
		} catch (error) {
			const kept = upload.current !== "" && !attemptFinished(error);
			setState((old) => (kept ? { ...old, phase: "paused" } : IDLE));
			throw error;
		}
	};

	return {
		/** Deletes what was sent of a paused one. */
		discard: async () => {
			try {
				await dropVideo(upload.current);
				upload.current = "";
				setState(IDLE);
			} catch (error) {
				toast.error(errorMessage(error));
			}
		},
		/** Another file was chosen: nothing to say about the old one. */
		forget: () => {
			upload.current = "";
			setState(IDLE);
		},
		send,
		state,
		stop: () => controller.current?.abort(),
	};
}

export type VideoUpload = ReturnType<typeof useVideoUpload>;
