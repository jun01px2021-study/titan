import type { AdventState } from "@hype/contracts/advent";
import type { Metadata } from "next";

import { UPDATE_NAME } from "@/components/legends/legends-data";
import { LegendsPage } from "@/components/legends/legends-page";
import { apiGet } from "@/lib/api";
import { getLegendsFeed } from "@/lib/legends-feed";
import { getLegendsHunt } from "@/lib/legends-hunt";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"The 2026 titan.tf major update: the seven legends, the Titan Launcher, a new Loadout, servers with your own ping, bounties, all 125 taunts and snow for the winter.",
	path: "/return-of-the-legends",
	title: `${UPDATE_NAME} Update`,
});

export default async function ReturnOfTheLegendsPage() {
	const [hunt, advent, feed] = await Promise.all([
		getLegendsHunt(),
		// The calendar is a seasonal extra: a failed read leaves it out.
		apiGet<AdventState>("/api/advent").catch(() => null),
		// The newest update notes; a failed read is an empty list.
		getLegendsFeed(),
	]);
	return <LegendsPage advent={advent} feed={feed} hunt={hunt} />;
}
