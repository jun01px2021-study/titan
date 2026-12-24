"use client";

import { siteThemeOfItem } from "@hype/contracts/site-themes";
import type { ThemeLook } from "@hype/contracts/theme-look";
import { usePhone } from "@hype/ui/hooks/use-media-query";

import { TrySiteThemeButton } from "@/components/site-themes/try-site-theme-button";

import { SiteThemeMockup } from "./site-theme-mockup";

/**
 * The preview of the website slot: the site in the theme pointed at or worn,
 * with the way to try it on the real one. A phone's half-screen drawer has no
 * room for it over the tiles, so there it is the button alone. The button's
 * place is kept, so the tiles stay under the pointer.
 */
export function SiteThemePreview({
	design,
	itemId,
}: {
	/** The viewer's own design (#1947), in place of an item. */
	design?: ThemeLook;
	itemId: string | undefined;
}) {
	const theme = siteThemeOfItem(itemId);
	const phone = usePhone();
	return (
		<div className="grid gap-2 md:grid-rows-[auto_2rem]">
			{phone ? null : (
				<SiteThemeMockup className="h-[34dvh]" design={design} theme={theme} />
			)}
			{theme ? (
				<TrySiteThemeButton
					className="max-md:h-11 md:justify-self-center"
					theme={theme}
				/>
			) : null}
		</div>
	);
}
