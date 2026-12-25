import type { SeasonsResponse } from "@hype/contracts/progression";
import { redirect } from "next/navigation";

import { CAREER_HREF } from "@/config/leaderboard-pages";
import { apiGetPublic } from "@/lib/api";
import { NOINDEX } from "@/lib/seo";

export const metadata = NOINDEX;

/**
 * `current` is also the last season, frozen, until the next one opens. Without
 * an answer it opens Career, never an error page.
 */
const seasonRuns = () =>
	apiGetPublic<SeasonsResponse>("/api/progression/seasons").then(
		({ current }) => current?.status === "active",
		() => false
	);

/**
 * /leaderboards: the running season, or Career when none runs (#2051). An old
 * link with a region or country is on Career before it gets here
 * (lib/addresses/profile.ts).
 */
export default async function LeaderboardsIndexPage() {
	const runs = await seasonRuns();
	redirect(runs ? "/leaderboards/seasons" : CAREER_HREF);
}
