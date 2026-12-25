import type { MercSpec } from "@hype/tf-stage";
import { cn } from "@hype/ui/lib/utils";

/**
 * A merc's class in his team colour, as a picture: what a 3D merc shows in
 * low performance mode until somebody asks for the 3D one. Fills its box,
 * feet at the bottom.
 */
export function MercStill({
	className,
	cls,
	fetchPriority,
	label = "",
	team = "red",
}: {
	className?: string;
	cls: MercSpec["cls"];
	/** "low" for one in the page's HTML, so it waits for the styles. */
	fetchPriority?: "low";
	/** What it shows; decorative without one. */
	label?: string;
	team?: MercSpec["team"];
}) {
	return (
		// biome-ignore lint/performance/noImgElement: a small static cut-out, already sized
		<img
			alt={label}
			className={cn("size-full object-contain object-bottom", className)}
			decoding="async"
			draggable={false}
			fetchPriority={fetchPriority}
			height={400}
			src={`/art/classes/${cls}-${team}.webp`}
			width={320}
		/>
	);
}
