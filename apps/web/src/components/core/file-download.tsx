"use client";

// What a download button does and shows (#471). A file of this site is read
// by the page, with a bar from the bytes that really came. A file on another
// host is the browser's own download: the page cannot see it arrive, so it
// says where to look and never draws a bar.
//
// The button stays a plain link with `fileClick` on it, so it works before
// the page is ready, and "save link as" and a middle click keep their meaning.
// `DownloadStatus` goes under it.

import { Button } from "@hype/ui/components/button";
import { Progress, ProgressValue } from "@hype/ui/components/progress";
import { cn } from "@hype/ui/lib/utils";
import { type MouseEvent, useSyncExternalStore } from "react";

import {
	type DownloadFile,
	type DownloadState,
	downloads,
	isRunning,
} from "@/lib/file-downloads";
import { linkKind, progressPercent, progressText } from "@/lib/file-progress";
import { formatBytes } from "@/lib/format";

const nothingYet = () => null;

/** What a file's download is doing now; null when nothing is going on. */
export function useDownload(href: string): DownloadState | null {
	return useSyncExternalStore(
		downloads.subscribe,
		() => downloads.get(href),
		nothingYet
	);
}

/** The click of a download link; the link's own `href` stays the file. */
export function fileClick(file: DownloadFile) {
	return (event: MouseEvent<HTMLElement>) => {
		const plain =
			event.button === 0 &&
			!(event.altKey || event.ctrlKey || event.metaKey || event.shiftKey);
		if (event.defaultPrevented || !plain) {
			return;
		}
		if (linkKind(file.href, { file: true, size: file.size }) === "page") {
			event.preventDefault();
			downloads.start(file);
		} else if (!downloads.handToBrowser(file)) {
			event.preventDefault();
		}
	};
}

/** The state in words. Running says one thing once: a reader is not a ticker. */
export function statusText(state: DownloadState | null): string {
	switch (state?.phase) {
		case "waiting":
		case "reading":
			return `Downloading ${state.name}`;
		case "done":
			return `Downloaded ${state.name}, ${formatBytes(state.bytes)}.`;
		case "browser":
			return `Your browser has ${state.name} now. Its downloads list shows the progress.`;
		case "cancelled":
			return `Cancelled ${state.name}.`;
		case "failed":
			return state.message;
		default:
			return "";
	}
}

/** The bar and its bytes; the bytes alone when the size is unknown. */
function StatusLine({
	state,
	waitingText,
}: {
	state: DownloadState;
	waitingText?: string;
}) {
	if (state.phase === "waiting") {
		return (
			<p aria-hidden className="min-w-0 flex-1 break-words">
				{waitingText ?? `Asking for ${state.name}`}
			</p>
		);
	}
	if (state.phase !== "reading") {
		return (
			<p
				aria-hidden
				className={cn(
					"min-w-0 flex-1 break-words",
					state.phase === "failed" && "text-destructive"
				)}
			>
				{statusText(state)}
			</p>
		);
	}
	const text = progressText(state.progress);
	const percent = progressPercent(state.progress);
	if (percent === null) {
		return <p className="min-w-0 flex-1 tabular-nums">{text} so far</p>;
	}
	return (
		<Progress
			aria-label={`Downloading ${state.name}`}
			className="min-w-32 flex-1 gap-x-2 gap-y-1"
			getAriaValueText={() => `${percent}%, ${text}`}
			value={percent}
		>
			<span className="tabular-nums">{text}</span>
			<ProgressValue className="text-xs" />
		</Progress>
	);
}

/**
 * The line under a download button: progress with Cancel, then how it ended,
 * with Try again after a failure. Takes no room while nothing is going on.
 */
export function DownloadStatus({
	className,
	file,
	onRetry,
	waitingText,
}: {
	className?: string;
	file: DownloadFile;
	/** Starts it over another way than the same file again. */
	onRetry?: () => void;
	/** Shown until the first byte, when the server has work to do first. */
	waitingText?: string;
}) {
	const state = useDownload(file.href);
	const running = isRunning(state);
	const again = state?.phase === "failed" || state?.phase === "cancelled";
	return (
		<>
			{/* Always here, so a reader hears the first change too. */}
			<span className="sr-only" role="status">
				{statusText(state)}
			</span>
			{state ? (
				<div
					className={cn(
						"flex w-full min-w-0 items-center gap-2 text-muted-foreground text-xs",
						className
					)}
				>
					<StatusLine state={state} waitingText={waitingText} />
					{/* One button for both, so the focus stays when Cancel turns into Try again. */}
					{running || again ? (
						<Button
							aria-label={`${running ? "Cancel" : "Try again:"} ${state.name}`}
							className="max-sm:h-9"
							onClick={() => {
								if (running) {
									downloads.cancel(file.href);
								} else if (onRetry) {
									onRetry();
								} else {
									downloads.start(file);
								}
							}}
							size="sm"
							type="button"
							variant="ghost"
						>
							{running ? "Cancel" : "Try again"}
						</Button>
					) : null}
				</div>
			) : null}
		</>
	);
}
