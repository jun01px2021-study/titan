import { plainText } from "@hype/contracts/colour-codes";
import { titleShimmerOf } from "@hype/contracts/title-keys";
import type { TitleRef } from "@hype/contracts/titles-catalog";
import { cn } from "@hype/ui/lib/utils";

import { ColouredRuns } from "./coloured-text";
import { TAG_FILL_DARK, themed } from "./tag-style";

/** Some name rows have no gap: keep the title off the last letter. */
const BASE = "ms-[0.3em] shrink-0 whitespace-nowrap font-normal text-[0.9em]";

/**
 * The title a player wears (#945), right after their name: its words in its
 * colour, painted like a name tag (`ColouredRuns`: on TF2's chat fill where a
 * theme cannot carry the colour).
 *
 * The Titan+ title shimmers instead (#1256): the moving name gradient of
 * flair.css (`.flair-name--spectrum.flair-anim`) with the Titan+ colour set
 * of titles.css, the same stops the game draws. They are pale, so on the light theme it
 * sits on TF2's dark chat fill, like a tag that fails there; the dark theme
 * has no fill. Reduced motion keeps the gradient, still.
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
	if (titleShimmerOf(title.key) === "plus") {
		return (
			<span
				className={cn(BASE, "rounded-[0.25em] px-[0.3em] dark:px-0", className)}
				style={{ backgroundColor: themed(TAG_FILL_DARK, null) }}
			>
				<span className="flair-name--spectrum flair-name--titan-plus flair-anim">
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
