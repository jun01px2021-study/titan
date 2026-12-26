import { LOADING_ACTIVITY } from "@/components/stats/board-samples";
import { ActivityTable } from "@/components/stats/leaderboard-tables";
import { ScopedBoardLoading } from "@/components/stats/scoped-board-loading";

export default function ActivityLoading() {
	return (
		<ScopedBoardLoading
			basePath="/leaderboards/activity"
			description="Top 25 by posts + threads. Score = posts×10 + comments + subscriptions×0.2 + likes received×5/2.5 + likes given×2/1 + threads×20 + thread comments + threads subscribed×2 + reactions given×0.4 + thread-comment likes given×2 + reactions received×0.2 + thread-comment likes received×0.1."
			id="activity"
			title="Activity Leaderboards"
		>
			<ActivityTable rows={LOADING_ACTIVITY} />
		</ScopedBoardLoading>
	);
}
