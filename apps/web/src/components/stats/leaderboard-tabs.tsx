import { SubNav } from "@/components/site/sub-nav";
import { SCOPE_PARAMS } from "@/components/stats/board-scope";
import { LEADERBOARD_NAV } from "@/components/stats/leaderboard-nav";

/** The leaderboards' tabs (server component). */
export function LeaderboardTabs() {
	return (
		<SubNav items={LEADERBOARD_NAV} keepQuery={SCOPE_PARAMS} scroll={false} />
	);
}
