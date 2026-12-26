import { ArcadeGameNav } from "@/components/stats/arcade-game-nav";
import { LOADING_ARCADE } from "@/components/stats/board-samples";
import { CasinoTable } from "@/components/stats/leaderboard-tables";
import { ScopedBoardLoading } from "@/components/stats/scoped-board-loading";

export default function ArcadeBoardLoading() {
	return (
		<ScopedBoardLoading
			basePath="/leaderboards/arcade"
			description="Arcade records of the top 25 players by score."
			id="arcade"
			nav={<ArcadeGameNav />}
			title="Arcade Leaderboards"
		>
			<CasinoTable rows={LOADING_ARCADE} />
		</ScopedBoardLoading>
	);
}
