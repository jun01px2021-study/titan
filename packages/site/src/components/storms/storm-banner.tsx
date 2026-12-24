"use client";

import type { ReactNode } from "react";

import { stormClock, stormTurn } from "./storm-clock";
import { StormMark } from "./storm-mark";
import { useStorm } from "./use-storms";

/** The look of the banner's one button; its words are the host's. */
export const STORM_BANNER_ACTION =
	"ml-auto inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-full bg-brand-foreground/15 px-3 font-bold text-sm outline-none transition-colors hover:bg-brand-foreground/25 focus-visible:ring-2 focus-visible:ring-brand-foreground disabled:opacity-60";

/**
 * One slim line while an Overcharge Storm is on (#1973): its name, the time
 * left and one button. Nothing at any other time. The website floats it, the
 * launcher puts it on top of the page: `className` is for the box around it.
 */
export function StormBanner({
	action,
	className,
}: {
	action?: ReactNode;
	className?: string;
}) {
	const { now, shown } = useStorm({ runningOnly: true });
	if (!shown?.running) {
		return null;
	}
	return (
		<section
			aria-label="Overcharge Storm"
			className={className}
			data-slot="storm-banner"
		>
			<div className="pointer-events-auto flex h-10 w-full min-w-0 items-center gap-2 rounded-full bg-brand pr-1 pl-3 text-brand-foreground text-sm">
				<StormMark className="size-5 shrink-0" />
				<strong className="min-w-0 truncate font-bold">Overcharge Storm</strong>
				<span className="shrink-0 pr-1 tabular-nums">
					<span className="sr-only">ends in </span>
					{stormClock(stormTurn(shown) - now)}
				</span>
				{action}
			</div>
		</section>
	);
}
