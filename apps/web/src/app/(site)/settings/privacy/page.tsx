import type { Metadata } from "next";

import { PrivacySettings } from "./privacy-settings";

export const metadata: Metadata = {
	description:
		"Who can see your profile, send you trades, and the players you blocked.",
	title: "Privacy",
};

export default function PrivacySettingsPage() {
	return <PrivacySettings />;
}
