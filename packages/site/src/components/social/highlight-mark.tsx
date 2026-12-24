import { SparklesIcon } from "lucide-react";
import type { FeedPost } from "./types";

/** A highlighted post's card (#345): a flat tint of the accent, no more. */
export const HIGHLIGHT_LOOK = "bg-brand/10 hover:bg-brand/10";

/** The server sends the end only while the highlight runs. */
export const isHighlighted = (post: FeedPost): boolean =>
	post.deleted === 0 && Boolean(post.highlightedUntil);

/** The line over a highlighted post, like the one over a pinned post. */
export function HighlightedLine() {
	return (
		<div
			className="-mb-1 flex min-h-6 items-center gap-1.5 px-4 pt-3 font-semibold text-muted-foreground text-xs"
			data-highlighted=""
		>
			<SparklesIcon aria-hidden="true" className="size-3.5" />
			Highlighted
		</div>
	);
}
