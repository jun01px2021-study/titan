import type { TugState } from "@hype/contracts/tug-of-war";
import { buttonVariants } from "@hype/ui/components/button";
import Link from "next/link";

import { TugRope } from "./tug-rope";

/** Black vs White on the events page, only while it runs. */
export function TugOnNow({ state }: { state: TugState | null }) {
	const event = state?.event;
	if (!event || event.phase === "ended") {
		return null;
	}
	const canPick = event.phase === "live" && !state.viewer?.side;
	return (
		<section className="space-y-5 rounded-3xl bg-card p-5 sm:p-8">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div className="min-w-0">
					<p className="text-muted-foreground text-sm">Black vs White</p>
					<h2 className="text-pretty font-semibold text-lg">{event.name}</h2>
				</div>
				<Link className={buttonVariants()} href="/black-vs-white">
					{canPick ? "Pick your side" : "See the rope"}
				</Link>
			</div>
			<TugRope event={event} />
		</section>
	);
}
