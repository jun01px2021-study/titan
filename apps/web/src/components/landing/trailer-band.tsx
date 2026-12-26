import { cn } from "@hype/ui/lib/utils";

import { UPDATE_NAME } from "@/components/legends/legends-data";
import { TRAILER } from "@/components/legends/legends-trailer";
import { TrailerVideo } from "@/components/legends/trailer-video";
import { DISPLAY, KICKER, LANDING_BAND, TextLink } from "./parts";

/**
 * The newest update trailer on the front page, right under the hero, with a
 * way into the full update page. The same film and files as the update page
 * (legends-trailer.tsx), so a new cut changes both. The film does not
 * load until the visitor presses play.
 */
export function TrailerBand() {
	return (
		<section
			aria-labelledby="landing-trailer-title"
			className={cn(
				"@2xl:mt-5 bg-[var(--tl-ink)] @2xl:p-8 px-3 py-6 text-[var(--tl-cream)]",
				LANDING_BAND
			)}
			id="trailer"
		>
			<div className="mb-5 flex flex-wrap items-end justify-between gap-4">
				<div>
					<p className={cn(KICKER, "opacity-80")}>New update</p>
					<h2
						className={cn(
							DISPLAY,
							"mt-1 text-[clamp(1.9rem,6cqw,3.5rem)] leading-[0.95]"
						)}
						id="landing-trailer-title"
					>
						{UPDATE_NAME}
					</h2>
					<p className="mt-2 font-medium">
						Titan 2 to Titan 3 in {TRAILER.length}.
					</p>
				</div>
				<TextLink href="/return-of-the-legends">Read the update</TextLink>
			</div>
			<div className="overflow-hidden rounded-[14px] bg-black">
				<TrailerVideo
					className="block aspect-video h-auto w-full bg-black"
					labelledBy="landing-trailer-title"
					large={TRAILER.src1080}
					poster={TRAILER.poster}
					small={TRAILER.src720}
				/>
			</div>
		</section>
	);
}
