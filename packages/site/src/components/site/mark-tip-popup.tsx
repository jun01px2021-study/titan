"use client";

import { Tooltip, TooltipContent } from "@hype/ui/components/tooltip";

/** The tip of a `MarkTip`, in a chunk of its own: few pages have a tooltip. */
export default function MarkTipPopup({
	anchor,
	words,
}: {
	anchor: HTMLElement;
	words: string;
}) {
	return (
		<Tooltip open>
			<TooltipContent
				anchor={anchor}
				className="pointer-events-none"
				sideOffset={6}
			>
				{words}
			</TooltipContent>
		</Tooltip>
	);
}
