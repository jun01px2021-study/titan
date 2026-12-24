import type { TugEventView } from "@hype/contracts/tug-of-war";
import { cn } from "@hype/ui/lib/utils";

import { standing } from "./tug-text";

/** How far from the middle the knot goes, in percent of the width. */
const REACH = 44;

/**
 * The rope. The knot goes to the side in front and reaches the end when that
 * side has the lead it needs.
 */
export function TugRope({
	className,
	event,
}: {
	className?: string;
	event: Pick<TugEventView, "phase" | "position" | "teams" | "winner">;
}) {
	return (
		<div className={className}>
			<p className="text-balance text-center font-display font-extrabold text-2xl uppercase leading-none sm:text-3xl">
				{standing(event)}
			</p>
			<div aria-hidden="true" className="relative mt-5 h-12">
				<span className="absolute inset-y-0 left-0 w-3 rounded-full bg-black ring-1 ring-border" />
				<span className="absolute inset-y-0 right-0 w-3 rounded-full bg-white ring-1 ring-border" />
				<span className="absolute inset-x-3 top-1/2 h-2 -translate-y-1/2 bg-[repeating-linear-gradient(115deg,#b98a4e_0_7px,#8f6632_7px_10px)]" />
				<span className="absolute inset-y-1 left-1/2 w-px -translate-x-1/2 bg-muted-foreground" />
				<span
					className="absolute top-1/2 size-7 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand ring-4 ring-card transition-[left] duration-700 motion-reduce:transition-none"
					style={{ left: `${50 + event.position * REACH}%` }}
				/>
			</div>
			<div
				aria-hidden="true"
				className={cn(
					"mt-2 flex justify-between font-semibold text-sm",
					"text-muted-foreground"
				)}
			>
				<span>Black</span>
				<span>White</span>
			</div>
		</div>
	);
}
