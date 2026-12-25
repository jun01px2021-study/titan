import type { DailyGamesResponse } from "@hype/contracts/daily-games/types";
import type { Metadata } from "next";

import { DailyGames } from "@/components/daily-games/daily-games";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { apiGet } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

const PATH = "/arcade/daily";

export const metadata: Metadata = pageMetadata({
	description:
		"Daily Games on titan.tf: one free coin a day for three short games, Supply Drop, Payload Push and Locker Match. Every play pays gems and XP. Nothing is staked.",
	path: PATH,
	title: "Daily Games",
});

const CRUMBS = breadcrumbList([
	{ name: "Arcade", path: "/arcade" },
	{ name: "Daily Games", path: PATH },
]);

export default async function DailyGamesPage() {
	const initial = await apiGet<DailyGamesResponse>("/api/arcade/daily");
	return (
		<>
			<JsonLd data={CRUMBS} />
			<DailyGames initial={initial} now={Date.now()} />
		</>
	);
}
