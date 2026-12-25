"use client";

import { findFlairItem } from "@hype/contracts/flair-catalog";
import { siteThemeOfItem } from "@hype/contracts/site-themes";
import { cn } from "@hype/ui/lib/utils";
import type { ReactNode } from "react";

import { FlairPicture } from "@/components/flair/flair-preview";
import { ThemeThumb } from "@/components/flair/theme-scene";
import { SiteThemeThumb } from "@/components/site-themes/site-theme-thumb";
import { useMe } from "@/hooks/use-me";

/**
 * The Flair swatch is drawn for a tile of 80 px; these steps grow or shrink
 * it with the box it sits in, from a 24 px list icon to the item page.
 */
const FIT = cn(
	"@min-[2.5rem]:scale-[0.62] @min-[2rem]:scale-50 scale-[0.4]",
	"@min-[3rem]:scale-75 @min-[4rem]:scale-100 @min-[5rem]:scale-125",
	"@min-[7rem]:scale-[1.75] @min-[9rem]:scale-[2.25]",
	"@min-[11rem]:scale-[2.75] @min-[14rem]:scale-[3.5]"
);

/**
 * Far from the screen the look is not drawn, so its pictures are not loaded
 * either: a profile theme alone has eight. The box has its size without them.
 */
const BOX =
	"@container relative block size-full overflow-hidden [content-visibility:auto]";

/** The picture of a Flair item: the look itself, drawn, as it is worn. */
export function SiteLookArt({ id, name }: { id: string; name: string }) {
	const { data: me } = useMe();
	const item = findFlairItem(id);
	if (!item) {
		return null;
	}
	// A theme's own picture fills the box; a look is drawn as it is worn.
	const siteTheme = siteThemeOfItem(id);
	let art: ReactNode;
	if (siteTheme) {
		art = <SiteThemeThumb className="size-full" theme={siteTheme} />;
	} else if (item.kind === "theme") {
		art = <ThemeThumb className="size-full" id={id} />;
	} else {
		art = (
			<span
				aria-hidden="true"
				className={cn(
					"absolute top-1/2 left-1/2 w-16 -translate-x-1/2 -translate-y-1/2",
					FIT
				)}
			>
				<FlairPicture
					item={item}
					kind={item.kind}
					owner={me?.user.steamId ?? ""}
				/>
			</span>
		);
	}
	return name ? (
		<span aria-label={name} className={BOX} role="img">
			{art}
		</span>
	) : (
		<span className={BOX}>{art}</span>
	);
}
