import type { Metadata } from "next";

import { HashForward } from "@/components/core/hash-forward";

import { CustomizationSettings } from "./customization-settings";

export const metadata: Metadata = {
	description: "Theme, colours, snow and motion.",
	title: "Customization",
};

/**
 * What you own and wear moved to the Loadout's Site part (#933); the rows
 * named after the shared list have its names since #668.
 */
const MOVED = {
	flair: "/loadout/site#look",
	"setting-music": "/settings/customization#setting-siteMusic",
	"setting-nav-dock": "/settings/customization#setting-navDock",
	"setting-quiet": "/settings/customization#setting-quietLook",
	"setting-sfx": "/settings/customization#setting-siteSounds",
	"setting-show-flair": "/settings/customization#setting-othersFlair",
	"setting-site-snow": "/settings/customization#setting-siteSnow",
	"setting-snow": "/settings/customization#setting-siteSnow",
	"setting-walletLeather": "/loadout/site#setting-walletLeather",
};

export default function CustomizationSettingsPage() {
	return (
		<>
			<HashForward moved={MOVED} />
			<CustomizationSettings />
		</>
	);
}
