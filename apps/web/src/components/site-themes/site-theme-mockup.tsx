"use client";

import type { SiteThemeId } from "@hype/contracts/site-themes";
import type { ThemeLook } from "@hype/contracts/theme-look";
import { cn } from "@hype/ui/lib/utils";
import dynamic from "next/dynamic";

/** The mock-up's own box: as high before it is loaded as after. */
const BOX = "h-[45dvh] max-h-104 min-h-64";

export interface SiteThemeMockupProps {
	/** Another height for the mock-up's box. */
	className?: string;
	/** The viewer's own design (#1947), in place of `theme`. */
	design?: ThemeLook;
	/** Null: the website in its normal look. */
	theme: SiteThemeId | null;
}

// A page of the site with its menu and shop items: loaded when a preview opens.
const Stage = dynamic(
	() => import("./site-theme-mockup-stage").then((m) => m.SiteThemeMockupStage),
	{ ssr: false }
);

/**
 * The website in a theme (#1891), as a small page in a frame of
 * its own, by day and by night, on a desktop and on a phone. The one full
 * preview of a site theme everywhere: the Shop, the inventory, the Market, the
 * Item Catalog and the Loadout. Tiles and the hover card keep SiteThemeThumb.
 */
export function SiteThemeMockup({
	className,
	design,
	theme,
}: SiteThemeMockupProps) {
	const box = cn(BOX, className);
	return (
		// The switches (52px on a phone, else 40px) and the gap under them.
		<div className="grid min-w-0 grid-rows-[3.25rem_auto] gap-2 md:grid-rows-[2.5rem_auto]">
			<div className={cn("col-start-1 row-start-2 rounded-xl bg-muted", box)} />
			<Stage className={box} design={design} theme={theme} />
		</div>
	);
}
