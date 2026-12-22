import { isMinor } from "@hype/contracts/age";
import type { Metadata } from "next";

import { Landing } from "@/components/landing/landing";
import { SITE_LANDING_READS } from "@/components/landing/site-reads";
import { pageMetadata } from "@/lib/seo";
import { HOME_DESCRIPTION } from "@/lib/seo-site";
import { getMe } from "@/lib/session";

// The same page as the signed-out home, so search engines keep `/`; shared,
// it shows the About card (lib/og/sections.ts).
export const metadata: Metadata = {
	...pageMetadata({
		description: HOME_DESCRIPTION,
		path: "/about",
		title: "About Titan",
	}),
	alternates: { canonical: "/" },
};

/**
 * The landing page at a stable address, for everyone: signed in, `/` is the
 * timeline, so this is where players see what titan.tf is (titan#452).
 * Signed in, its sign-in buttons lead to the player's profile and feed.
 */
export default async function AboutPage() {
	const me = await getMe();
	return (
		<Landing
			arcade={!isMinor(me?.age?.bracket)}
			reads={SITE_LANDING_READS}
			viewer={me ? { steamId: me.user.steamId } : null}
		/>
	);
}
