"use client";

import { Button } from "@hype/ui/components/button";
import { Progress, ProgressLabel } from "@hype/ui/components/progress";

import { ConfirmButton } from "@/components/core/confirm-button";
import { formatBytes } from "@/lib/format";

import type { VideoUpload } from "./use-video-upload";

const LABELS = {
	checking: "Checking your video",
	paused: "Your video stopped on its way",
	sending: "Sending your video",
} as const;

/** How far a video is, with Stop; stopped, what was sent can be deleted. */
export function VideoProgress({ upload }: { upload: VideoUpload }) {
	const { percent, phase, sent, total } = upload.state;
	if (phase === "idle") {
		return null;
	}
	return (
		<div className="space-y-2.5 rounded-lg bg-tint p-3 sm:col-span-2">
			<Progress value={percent}>
				<ProgressLabel>{LABELS[phase]}</ProgressLabel>
				<span className="ml-auto text-muted-foreground text-sm tabular-nums">
					{percent}%
				</span>
			</Progress>
			<div className="flex items-center justify-between gap-3">
				<p className="min-w-0 text-muted-foreground text-xs tabular-nums">
					{formatBytes(sent)} of {formatBytes(total)}.{" "}
					{phase === "paused"
						? "Send it again and it goes on from there."
						: "You can close this form, but keep the page open."}
				</p>
				{phase === "sending" ? (
					<Button
						className="shrink-0"
						onClick={upload.stop}
						size="sm"
						type="button"
						variant="secondary"
					>
						Stop
					</Button>
				) : null}
				{phase === "paused" ? (
					<ConfirmButton
						className="shrink-0"
						confirmLabel="Delete"
						description="What was sent so far is deleted. You can start again from the beginning."
						destructive
						onConfirm={upload.discard}
						size="sm"
						title="Delete this upload?"
						variant="ghost"
					>
						Delete
					</ConfirmButton>
				) : null}
			</div>
		</div>
	);
}
