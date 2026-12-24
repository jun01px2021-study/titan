import type { UpdatesPage } from "@hype/contracts/updates";
import type { Metadata } from "next";

import type { HomeResponse } from "@/components/core/types";
import { Welcome } from "@/components/ingame/welcome";
import {
	readWelcome,
	type WelcomeReads,
} from "@/components/ingame/welcome-data";
import type { BrowserResponse } from "@/components/servers/types";
import { apiGet, apiGetOrNull, apiGetPublicOrNull } from "@/lib/api";
import { getFeatureFlags } from "@/lib/feature-flags";
import { getFeatureSwitches } from "@/lib/feature-switches";
import { getMe } from "@/lib/session";

export const metadata: Metadata = {
	description:
		"The page Titan's game servers open when you join: who is playing, the latest updates and the ways into the site.",
	robots: { index: false },
	title: "Welcome",
};

const READS: WelcomeReads = {
	flags: getFeatureFlags,
	home: () => apiGetOrNull<HomeResponse>("/api/core/home"),
	me: getMe,
	servers: () => apiGet<BrowserResponse>("/api/servers"),
	switches: getFeatureSwitches,
	updates: () => apiGetPublicOrNull<UpdatesPage>("/api/updates"),
};

/**
 * The game's welcome page: the servers open it in the big MOTD panel after a
 * player picks a team (@hype/contracts/ingame). It stands outside the site
 * shell: the panel is one fixed screen, and every tile leads into the site.
 */
export default async function WelcomePage() {
	return <Welcome data={await readWelcome(READS)} />;
}
