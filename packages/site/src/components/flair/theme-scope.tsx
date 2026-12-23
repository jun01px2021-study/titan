import type { FlairLoadout } from "@hype/contracts/flair-catalog";
import { cn } from "@hype/ui/lib/utils";
import type { ReactNode } from "react";

import { BannerArt } from "./art";
import { flairSlug, ownerAttr, wornId, wornTheme } from "./flair-model";

/**
 * A part of the page in the colours of its player's theme (#1616): the profile,
 * the small profile card and the preview of either. It sets the site's own
 * colour tokens (flair-themes.css), so everything inside follows. Without a
 * theme it is a plain box with `className`.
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
	const theme = wornTheme(flair);
	return (
		<div
			className={className}
			data-profile-theme={theme ? flairSlug(theme) : undefined}
			data-theme-own={theme && own ? "" : undefined}
		>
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
	const themed = wornTheme(flair) !== undefined;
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
