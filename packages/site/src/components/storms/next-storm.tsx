"use client";

import type { StormsAnswer } from "@hype/contracts/overcharge-storm";
import { Skeleton } from "@hype/ui/components/skeleton";
import type { ReactNode } from "react";

import { useShownZone } from "@/hooks/use-viewer-zone";

import { stormClock, stormTimes, stormTurn } from "./storm-clock";
import { StormMark } from "./storm-mark";
import { StormReminder } from "./storm-reminder";
import { useStorm } from "./use-storms";

/** The look of the card's button; its words are the host's. */
export const STORM_ACTION =
	"inline-flex h-9 items-center justify-center whitespace-nowrap rounded-full bg-brand px-4 font-semibold text-brand-foreground text-sm outline-none transition-colors hover:bg-brand/90 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60";

/**
 * The next Overcharge Storm, or the one that is on (#1973): when it runs on
 * the viewer's clock, the countdown, the host's join button and the reminder
 * switch. With none in the next 24 hours there is no card.
 */
export function NextStorm({
	action,
	initial = null,
	zone,
}: {
	action?: ReactNode;
	/** The server's read, for the first paint. */
	initial?: StormsAnswer | null;
	/** The launcher's own time zone; the website's is the viewer's. */
	zone?: string;
}) {
	const { now, pending, shown } = useStorm({ initial });
	const viewer = useShownZone();
	if (!shown) {
		return pending ? <Skeleton className="h-24 w-full rounded-3xl" /> : null;
	}
	const left = stormClock(stormTurn(shown) - now);
	return (
		<section
			aria-label="Overcharge Storm"
			className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-3xl bg-card p-4"
			data-testid="next-storm"
		>
			<span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-brand/15 text-brand-text">
				<StormMark className="size-8" />
			</span>
			<div className="min-w-0 flex-1 basis-56">
				<h2 className="font-display font-extrabold text-lg uppercase leading-none">
					{shown.running ? "Overcharge Storm" : "Next Overcharge Storm"}
				</h2>
				<p className="mt-2 flex flex-wrap gap-x-3 text-sm tabular-nums">
					<span className="font-semibold">
						{shown.running ? `On now, ends in ${left}` : `Starts in ${left}`}
					</span>
					<span className="text-muted-foreground">
						{stormTimes(shown.storm, now, zone ?? viewer)}
					</span>
				</p>
				<p className="mt-1 text-muted-foreground text-sm">
					Far more Overclocked, Australium and Cursed robots on every Titan
					server, each for 1.5x XP.
				</p>
			</div>
			<div className="flex flex-wrap items-center gap-x-4 gap-y-3">
				<StormReminder />
				{action}
			</div>
		</section>
	);
}
