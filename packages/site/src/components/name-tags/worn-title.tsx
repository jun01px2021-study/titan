import { plainText } from "@hype/contracts/colour-codes";
import {
	titleGradientOf,
	titleGradientStyle,
} from "@hype/contracts/title-gradient";
import type { TitleRef } from "@hype/contracts/titles-catalog";
import { cn } from "@hype/ui/lib/utils";
import type { CSSProperties } from "react";

import { ColouredRuns } from "./coloured-text";
import { TAG_FILL_DARK, themed } from "./tag-style";

/**
 * Some name rows have no gap: keep the title off the last letter. One block, so
 * a row that cuts its line with "…" leaves out the whole title, never half of
 * its dark fill (#1415).
 */
const BASE =
	"ms-[0.3em] inline-block shrink-0 whitespace-nowrap font-normal text-[0.9em]";

/**
 * The title a player wears (#945), right after their name: its words in its
 * colour, painted like a name tag (`ColouredRuns`: on TF2's chat fill where a
 * theme cannot carry the colour).
 *
 * A title with a gradient (#1343: the Titan+ title, each title of the day,
 * or a title's own spec; contracts/title-gradient.ts) shimmers instead: a
 * text-clipped gradient (flair.css `.flair-name--spectrum`, titles.css
 * `.title-gradient`) in the same stops and loop the game draws. A sweep gives
 * each letter its own colour, moving left to right (#1321, like the game's
 * title drawn letter by letter); a pulse turns the whole word through the
 * stops. The stops are light, so on the light theme it sits on TF2's dark
 * chat fill, like a tag that fails there; the dark theme has no fill.
 * Reduced motion keeps the gradient, still.
 */
export function WornTitle({
	className,
	title,
}: {
	className?: string;
	title?: TitleRef | null;
}) {
	const name = plainText(title?.name ?? "").trim();
	if (!(title && name)) {
		return null;
	}
	const gradient = titleGradientOf(title);
	if (gradient) {
		const look = titleGradientStyle(gradient);
		return (
			<span
				className={cn(BASE, "rounded-[0.25em] px-[0.3em] dark:px-0", className)}
				style={{ backgroundColor: themed(TAG_FILL_DARK, null) }}
			>
				<span
					className={cn("flair-name--spectrum flair-anim", look.className)}
					data-title-gradient={gradient.mode}
					style={look.style as CSSProperties}
				>
					{name}
				</span>
			</span>
		);
	}
	return (
		<ColouredRuns
			className={cn(BASE, className)}
			runs={[{ color: title.color ?? "", text: name }]}
		/>
	);
}
