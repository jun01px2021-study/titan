"use client";

import { SubNav, type SubNavItem } from "@/components/site/sub-nav";
import { useFlags } from "@/hooks/use-flags";

const FILM: SubNavItem = { href: "/studio/film", title: "Film" };
const HUD: SubNavItem = { href: "/studio/hud", title: "HUD builder" };
const MISSIONS: SubNavItem = {
	href: "/studio/missions",
	title: "Mission Maker",
};

/**
 * Studio's tabs: the film maker, the HUD builder (#742) and the MvM Mission
 * Maker (#919). While the `hudBuilder` flag is off the builder is held off
 * (its layout sends /studio/hud to the downloads), so its tab is left out.
 */
export function StudioTabs() {
	const { hudBuilder } = useFlags();
	return (
		<SubNav
			items={hudBuilder ? [FILM, HUD, MISSIONS] : [FILM, MISSIONS]}
			label="Studio"
		/>
	);
}
