"use client";

import type { GallerySubmission } from "@hype/contracts/gallery-submissions-schemas";
import { ImageOffIcon } from "lucide-react";
import { useState } from "react";

import { VideoMark } from "../video-mark";

/** The picture, small (of a video its still). A turned down file is deleted, so that one has none. */
export function SubmissionThumb({
	className,
	submission,
}: {
	className?: string;
	submission: Pick<
		GallerySubmission,
		"height" | "imageUrl" | "status" | "video" | "width"
	>;
}) {
	const [gone, setGone] = useState(submission.status === "rejected");
	return (
		<span
			className={`relative flex aspect-video shrink-0 items-center justify-center overflow-hidden rounded-lg bg-tint-strong text-muted-foreground ${className ?? ""}`}
		>
			{gone ? (
				<ImageOffIcon aria-hidden className="size-5" />
			) : (
				// biome-ignore lint/performance/noImgElement: a private file behind the API, for its sender and staff only
				// biome-ignore lint/a11y/noNoninteractiveElementInteractions: a failed load, not an interaction
				<img
					alt=""
					className="size-full object-cover"
					height={submission.height}
					loading="lazy"
					onError={() => setGone(true)}
					src={submission.imageUrl}
					width={submission.width}
				/>
			)}
			{submission.video ? (
				<VideoMark
					className="top-1.5 right-1.5"
					seconds={submission.video.seconds}
				/>
			) : null}
		</span>
	);
}
