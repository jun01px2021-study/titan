import {
	LoadingPodium,
	ScopedBoardLoading,
} from "@/components/stats/board-loading";
import { LOADING_ROWS } from "@/components/stats/board-samples";
import { OverallTable } from "@/components/stats/leaderboard-tables";
import { CAREER_HREF } from "@/config/leaderboard-pages";

export default function CareerLoading() {
	return (
		<ScopedBoardLoading
			basePath={CAREER_HREF}
			description="Top 25 players by score (XP). Level, KDR and battle pass progress."
			id="career"
			title="Career Leaderboards"
		>
			<LoadingPodium />
			<OverallTable rows={LOADING_ROWS} />
		</ScopedBoardLoading>
	);
}
