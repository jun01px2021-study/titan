import { cn } from "@hype/ui/lib/utils";
import { PlayIcon } from "lucide-react";

import { videoLength } from "./video-length";

/** On the still of a video: a play sign, with its length when it is known. */
export function VideoMark({
	className,
	seconds,
}: {
	className?: string;
	seconds?: number;
}) {
	return (
		<span
			className={cn(
				"pointer-events-none absolute top-2 right-2 flex items-center gap-1 rounded-md bg-black/65 px-1.5 py-0.5 font-medium text-white text-xs tabular-nums",
				className
			)}
		>
			<PlayIcon aria-hidden="true" className="size-3 fill-current" />
			{seconds ? videoLength(seconds) : null}
		</span>
	);
}
