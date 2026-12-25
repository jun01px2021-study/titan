import { PageHeader } from "@/components/site/page-header";
import { LoadingPart } from "@/components/site/skullet";
import { ScopeBarView } from "@/components/stats/board-scope-bar";
import { OverallTable } from "@/components/stats/leaderboard-tables";
import { SAMPLE_OVERALL_ROWS, SAMPLE_SCOPE } from "@/components/stats/samples";
import { CAREER_HREF } from "@/config/leaderboard-pages";

const NO_REGIONS = new Map<string, number>();

/** One screen of rows: Skullet measures every cell before the page can paint. */
const LOADING_ROWS = SAMPLE_OVERALL_ROWS.slice(0, 10);

/**
 * Two layout touches for the skeleton only: the scope chips' row is a real
 * row from `sm` (the page lets it dissolve into the bar with `sm:contents`,
 * which has no box to measure), and the table rows lose their stripes (a
 * stripe drawn under skeleton blocks reads as a half-painted row).
 */
const SHAPE_FIXES =
	"sm:[&_nav>div]:mx-0 sm:[&_nav>div]:flex sm:[&_nav>div]:gap-1.5 sm:[&_nav>div]:overflow-visible sm:[&_nav>div]:p-0 [&_tbody>tr:nth-child(even)]:bg-transparent";

/**
 * A leaderboard while it loads: the real header, scope bar and table drawn
 * from layout samples, every word and number hidden behind skeleton blocks.
 * Each board has its own loading.tsx with it. One file for all of them would
 * also cover /leaderboards, which must send a visitor on before it draws.
 */
export default function BoardLoading() {
	return (
		<LoadingPart
			className={SHAPE_FIXES}
			id="leaderboards"
			label="Loading the leaderboards"
			loading
		>
			<PageHeader
				description="Top 25 players by score (XP). Level, KDR and battle pass progress."
				title="Leaderboards"
			/>
			<ScopeBarView
				basePath={CAREER_HREF}
				countries={[]}
				regionPlayers={NO_REGIONS}
				scope={SAMPLE_SCOPE}
			/>
			<OverallTable rows={LOADING_ROWS} />
		</LoadingPart>
	);
}
