import type { FlairLoadout } from "@hype/contracts/flair-catalog";
import type { ReactNode } from "react";

import { flairSlug, wornDesign, wornTheme } from "./flair-model";
import { FontSheet } from "./font-sheet";
import { dressing, lettering, ownThemeColours } from "./own-theme";

/**
 * A part of the page in the colours of its player's theme (#1616): the profile,
 * the player card and the preview of either. It sets the site's own
 * colour tokens (flair-themes.css), so everything inside follows. Without a
 * theme it is a plain box with `className`. A member's own design (#1783)
 * brings its colours and fonts along (flair-theme-own.css), and its cards, moves
 * and layout (flair-theme-parts.css).
 *
 * `own` is the viewer's own look: it stays while "Show other players' flair"
 * is off.
 */
export function ThemeScope({
	children,
	className,
	flair,
	own = false,
}: {
	children: ReactNode;
	className?: string;
	flair: FlairLoadout | null | undefined;
	own?: boolean;
}) {
	const design = wornDesign(flair);
	const theme = wornTheme(flair);
	const letters = lettering(design?.look.fonts);
	const dressed = design && dressing(design.look);
	const slug = design ? "own" : theme && flairSlug(theme);
	return (
		<div
			className={className}
			data-profile-theme={slug}
			data-theme-fonts={letters?.tokens}
			data-theme-own={slug && own ? "" : undefined}
			data-theme-parts={dressed?.tokens}
			style={
				design && {
					...ownThemeColours(design.look),
					...letters?.vars,
					...dressed?.vars,
				}
			}
		>
			{letters?.sheets.map((href) => (
				<FontSheet href={href} key={href} />
			))}
			{children}
		</div>
	);
}
