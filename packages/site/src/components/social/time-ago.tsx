"use client";

import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@hype/ui/components/tooltip";

import { useRelativeTime } from "@/components/site/relative-time";
import { formatDateTime } from "@/lib/format";

/** Live time of something that happened (legacy livestamp), with the absolute date on hover. */
export function TimeAgo({
	date,
	className,
}: {
	date: string;
	className?: string;
}) {
	const { iso, label } = useRelativeTime(date, true);
	return (
		<Tooltip>
			<TooltipTrigger
				render={
					<time className={className} dateTime={iso} suppressHydrationWarning />
				}
			>
				{label}
			</TooltipTrigger>
			<TooltipContent>{formatDateTime(date)}</TooltipContent>
		</Tooltip>
	);
}
