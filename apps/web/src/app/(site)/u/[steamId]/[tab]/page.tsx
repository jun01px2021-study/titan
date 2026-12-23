import type { Metadata, Route } from "next";
import { notFound, permanentRedirect } from "next/navigation";

import { ProfilePage, profileMetadata } from "@/components/social/profile-page";
import {
	isProfileTab,
	type ProfileTab,
	profileHref,
} from "@/config/profile-pages";

interface Props {
	params: Promise<{ steamId: string; tab: string }>;
}

/** The tab in the address; Activity is the profile itself. */
async function readTab(
	params: Props["params"]
): Promise<{ steamId: string; tab: ProfileTab }> {
	const { steamId, tab } = await params;
	if (!isProfileTab(tab)) {
		notFound();
	}
	if (tab === "activity") {
		permanentRedirect(profileHref(steamId, tab) as Route);
	}
	return { steamId, tab };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { steamId, tab } = await readTab(params);
	return profileMetadata(steamId, tab);
}

/** A player's profile on one of its other tabs (config/profile-pages.ts). */
export default async function UserProfileTabPage({ params }: Props) {
	const { steamId, tab } = await readTab(params);
	return <ProfilePage place={tab} steamId={steamId} />;
}
