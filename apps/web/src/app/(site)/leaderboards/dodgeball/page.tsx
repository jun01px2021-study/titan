import type { DodgeballRow } from "@hype/contracts/stats";
import type { ScopedLeaderboard } from "@hype/contracts/stats-regions";
import type { Metadata } from "next";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { PageHeader } from "@/components/site/page-header";
import { RememberedList } from "@/components/site/remembered-list";
import { BoardScopeBar } from "@/components/stats/board-scope-bar";
import { DodgeballTable } from "@/components/stats/leaderboard-tables";
import {
	loadBoard,
	type ScopeSearchParams,
} from "@/components/stats/load-board";
import { pageMetadata } from "@/lib/seo";

const BASE = "/leaderboards/dodgeball";
const API = "/api/stats/leaderboards/dodgeball";

type Board = ScopedLeaderboard<DodgeballRow>;
interface Props {
	searchParams: ScopeSearchParams;
}

export async function generateMetadata({
	searchParams,
}: Props): Promise<Metadata> {
	const { where } = await loadBoard<Board>(API, searchParams);
	const seo = pageMetadata({
		description:
			"Titan's TF2 Dodgeball League: the top 25 players by season 1 skill rating, with their season 2 rating and highest rocket speed. Global, by region or country.",
		path: "/leaderboards/dodgeball",
		title: "Dodgeball League",
	});
	// A region or country board keeps its scope in the tab title; the
	// canonical stays the Global board.
	return where ? { ...seo, title: `Dodgeball League${where}` } : seo;
}

export default async function DodgeballLeaderboardPage({
	searchParams,
}: Props) {
	const { data, where } = await loadBoard<Board>(API, searchParams);
	return (
		<>
			<JsonLd
				data={breadcrumbList([
					{ name: "Leaderboards", path: "/leaderboards" },
					{ name: "Dodgeball League", path: "/leaderboards/dodgeball" },
				])}
			/>
			<PageHeader
				description={`Top 25${where} by season 1 skill rating, with season 2 ratings and highest rocket speeds.`}
				title="Dodgeball League"
			/>
			<RememberedList choices="region country" name="board-dodgeball">
				<BoardScopeBar basePath={BASE} scope={data.scope} />
				<DodgeballTable rows={data.items} where={where} />
			</RememberedList>
		</>
	);
}
