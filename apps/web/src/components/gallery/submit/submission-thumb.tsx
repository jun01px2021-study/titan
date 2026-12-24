"use client";

import type { GallerySubmission } from "@hype/contracts/gallery-submissions-schemas";
import { ImageOffIcon } from "lucide-react";
import { useState } from "react";

/** The picture, small. A turned down file is deleted, so that one has none. */
export function SubmissionThumb({
	className,
	submission,
}: {
	className?: string;
	submission: Pick<
		GallerySubmission,
		"height" | "imageUrl" | "status" | "width"
	>;
}) {
	const [gone, setGone] = useState(submission.status === "rejected");
	return (
		<span
			className={`flex aspect-video shrink-0 items-center justify-center overflow-hidden rounded-lg bg-tint-strong text-muted-foreground ${className ?? ""}`}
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
		</span>
	);
}
