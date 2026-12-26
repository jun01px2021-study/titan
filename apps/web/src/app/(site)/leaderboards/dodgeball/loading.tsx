import { LOADING_DODGEBALL } from "@/components/stats/board-samples";
import { DodgeballTable } from "@/components/stats/leaderboard-tables";
import { ScopedBoardLoading } from "@/components/stats/scoped-board-loading";

export default function DodgeballLoading() {
	return (
		<ScopedBoardLoading
			basePath="/leaderboards/dodgeball"
			description="Top 25 by season 1 skill rating, with season 2 ratings and highest rocket speeds."
			id="dodgeball"
			title="Dodgeball League"
		>
			<DodgeballTable rows={LOADING_DODGEBALL} />
		</ScopedBoardLoading>
	);
}
