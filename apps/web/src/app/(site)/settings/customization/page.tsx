import type { Metadata } from "next";

import { HashForward } from "@/components/core/hash-forward";

import { CustomizationSettings } from "./customization-settings";

export const metadata: Metadata = {
	description: "Theme, colours, snow and motion.",
	title: "Customization",
};

/** What you own and wear moved to the Loadout's Site part (#933). */
const MOVED = {
	flair: "/loadout/site#look",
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
