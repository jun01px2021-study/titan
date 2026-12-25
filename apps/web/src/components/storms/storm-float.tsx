"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { fillsWindow } from "@/components/site/full-window";
import {
	STORM_BANNER_ACTION,
	StormBanner,
} from "@/components/storms/storm-banner";

/** Pages whose own card already shows the running Storm (next-storm.tsx). */
const WITH_CARD: ReadonlySet<string> = new Set(["/events", "/servers"]);

/**
 * The banner of a running Overcharge Storm (#1973), floating at the bottom of
 * the page: in the middle, on a phone left of the plus button, above both round
 * buttons and an announcement's pill (site/corner.css has their offsets).
 */
export function StormFloat() {
	const pathname = usePathname();
	if (WITH_CARD.has(pathname) || fillsWindow(pathname)) {
		return null;
	}
	return (
		<StormBanner
			action={
				<Link className={STORM_BANNER_ACTION} href="/servers">
					Join<span className="max-md:sr-only">&nbsp;a server</span>
				</Link>
			}
			className="corner-float pointer-events-none fixed left-3 z-30 max-w-[calc(100vw-5.5rem)] rounded-full shadow-[0_8px_24px_-8px_rgb(0_0_0/0.5)] md:left-1/2 md:max-w-md md:-translate-x-1/2 print:hidden max-md:[:root:has([data-announcement-float])_&]:mb-14 max-md:[:root:has([data-panel-button])_&]:mb-15"
		/>
	);
}
