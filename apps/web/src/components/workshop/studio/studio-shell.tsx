"use client";

import { Button } from "@hype/ui/components/button";
import { Spinner } from "@hype/ui/components/spinner";
import { cn } from "@hype/ui/lib/utils";
import { ImageIcon, TriangleAlertIcon, VideoIcon } from "lucide-react";
import { type ReactNode, useId, useRef, useState } from "react";

import { PICTURE_ACCEPT, VIDEO_ACCEPT } from "@/lib/studio/files";
import type { StudioSource } from "@/lib/studio/source";
import { useFileDrop } from "@/lib/use-file-drop";

import { type StudioSourceState, useStudioSource } from "./use-studio-source";

/** Drop or choose the file to start from. */
function MediaPicker({
	hint,
	onFile,
	state,
	takesVideo,
}: {
	hint: string;
	onFile: (file: File) => void;
	state: Exclude<StudioSourceState, { status: "ready" }>;
	takesVideo: boolean;
}) {
	const input = useRef<HTMLInputElement>(null);
	const hintId = useId();
	const [over, setOver] = useState(false);
	const reading = state.status === "reading";
	const Icon = takesVideo ? VideoIcon : ImageIcon;

	const dropTarget = useFileDrop<HTMLDivElement>((file) => {
		if (file && !reading) {
			onFile(file);
		}
	}, setOver);

	return (
		<div
			className={cn(
				"flex flex-col items-center gap-3 rounded-xl px-4 py-10 text-center transition-colors",
				over ? "bg-tint-strong" : "bg-tint"
			)}
			ref={dropTarget}
		>
			{reading ? (
				<>
					<Spinner className="size-6" />
					<p className="max-w-full truncate font-medium text-sm" role="status">
						Opening {state.fileName}
					</p>
				</>
			) : (
				<>
					<Icon aria-hidden className="size-8 text-brand-text" />
					<div className="space-y-1">
						<p className="font-display font-extrabold text-lg uppercase">
							{takesVideo
								? "Drop a video or picture here"
								: "Drop a picture here"}
						</p>
						<p className="max-w-md text-muted-foreground text-sm" id={hintId}>
							{hint} Nothing is uploaded until you use it.
						</p>
						{takesVideo ? (
							<p className="max-w-md text-muted-foreground text-xs">
								A YouTube link does not work here: YouTube does not allow
								downloads. Choose your own file, and put the link in the
								submission's Source as credit.
							</p>
						) : null}
					</div>
					<Button
						aria-describedby={hintId}
						onClick={() => input.current?.click()}
						type="button"
					>
						Choose a file
					</Button>
				</>
			)}
			{state.status === "error" ? (
				<p
					className="flex max-w-sm items-start gap-2 text-left text-destructive text-sm"
					role="alert"
				>
					<TriangleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
					{state.message}
				</p>
			) : null}
			<input
				accept={
					takesVideo ? `${PICTURE_ACCEPT},${VIDEO_ACCEPT}` : PICTURE_ACCEPT
				}
				aria-label={takesVideo ? "Video or picture file" : "Picture file"}
				className="sr-only"
				disabled={reading}
				onChange={(event) => {
					const file = event.target.files?.[0];
					// The same file can be chosen again after an error.
					event.target.value = "";
					if (file) {
						onFile(file);
					}
				}}
				ref={input}
				tabIndex={-1}
				type="file"
			/>
		</div>
	);
}

/** Every tool starts the same way: choose a file, then work on it. */
export function StudioShell({
	children,
	hint,
	takesVideo,
}: {
	children: (source: StudioSource) => ReactNode;
	hint: string;
	takesVideo: boolean;
}) {
	const { clear, pick, state } = useStudioSource(takesVideo);
	if (state.status !== "ready") {
		return (
			<MediaPicker
				hint={hint}
				onFile={pick}
				state={state}
				takesVideo={takesVideo}
			/>
		);
	}
	const { source } = state;
	return (
		<div className="grid gap-4">
			<div className="flex items-center justify-between gap-3">
				<p className="min-w-0 truncate font-medium text-sm">{source.name}</p>
				<Button onClick={clear} size="sm" type="button" variant="outline">
					Choose another file
				</Button>
			</div>
			{source.note ? (
				<p className="text-muted-foreground text-xs" role="status">
					{source.note}
				</p>
			) : null}
			{children(source)}
		</div>
	);
}
