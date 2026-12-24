import type { FlairLoadout } from "@hype/contracts/flair-catalog";
import { cn } from "@hype/ui/lib/utils";
import type { ReactNode } from "react";

import { BannerArt } from "./art";
import {
	flairSlug,
	isThemed,
	ownerAttr,
	wornDesign,
	wornId,
	wornTheme,
} from "./flair-model";
import { FontSheet } from "./font-sheet";
import { lettering, ownThemeColours } from "./own-theme";

/**
 * A part of the page in the colours of its player's theme (#1616): the profile,
 * the small profile card and the preview of either. It sets the site's own
 * colour tokens (flair-themes.css), so everything inside follows. Without a
 * theme it is a plain box with `className`. A member's own design (#1783)
 * brings its colours and fonts along (flair-theme-own.css).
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
	const slug = design ? "own" : theme && flairSlug(theme);
	return (
		<div
			className={className}
			data-profile-theme={slug}
			data-theme-fonts={letters?.tokens}
			data-theme-own={slug && own ? "" : undefined}
			style={design && { ...ownThemeColours(design.look), ...letters?.vars }}
		>
			{letters?.sheets.map((href) => (
				<FontSheet href={href} key={href} />
			))}
			{children}
		</div>
	);
}

/**
 * The small profile card in its player's theme: their banner across the top
 * and the card in the theme's colours. Without a theme it is the plain card.
 */
export function ThemedCard({
	children,
	className,
	flair,
	own,
	steamId,
}: {
	children: ReactNode;
	className?: string;
	flair: FlairLoadout | null | undefined;
	own: boolean;
	steamId: string;
}) {
	const themed = isThemed(flair);
	const banner = themed ? wornId(flair, "banner") : undefined;
	return (
		<ThemeScope
			className={cn(themed && "theme-card", className)}
			flair={flair}
			own={own}
		>
			{banner ? (
				<span data-flair-owner={ownerAttr(steamId)}>
					<BannerArt className="theme-card-banner" id={banner} />
				</span>
			) : null}
			{children}
		</ThemeScope>
	);
}
