import { TOURNAMENT_PAGE, TOURNAMENTS_PATH } from "@hype/contracts/tournaments";
import type {
	TournamentHub as Hub,
	Tournament,
	TournamentPlaces,
} from "@hype/contracts/tournaments-schemas";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { BackLink } from "@/components/site/back-link";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { PageLinks, pageParam } from "@/components/support/page-links";
import { ManageTournaments } from "@/components/tournament/manage-tournaments";
import { Standings } from "@/components/tournament/standings";
import { TournamentHub } from "@/components/tournament/tournament-hub";
import { Part, TournamentView } from "@/components/tournament/tournament-view";
import { apiGet, apiGetForPage } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

const TITLE = "Battle of Titan.TF";
const DESCRIPTION =
	"A tournament of rounds on the Titan servers. Everyone who plays in the first round is in, each round has one task, and one player wins.";
const OBJECT_ID = /^[a-f0-9]{24}$/;

export const metadata: Metadata = pageMetadata({
	description: DESCRIPTION,
	path: TOURNAMENT_PAGE,
	title: TITLE,
});

/** One tournament with its final places, by page: `?id=…&page=…`. */
async function Results({ id, page }: { id: string; page: number }) {
	if (!OBJECT_ID.test(id)) {
		notFound();
	}
	const path = `${TOURNAMENTS_PATH}/${id}`;
	const [tournament, places] = await Promise.all([
		apiGetForPage<Tournament>(path),
		apiGetForPage<TournamentPlaces>(`${path}/places`, { page }),
	]);
	return (
		<>
			<BackLink className="mb-4" href={TOURNAMENT_PAGE}>
				Newest tournament
			</BackLink>
			<PageHeader title={TITLE} />
			<TournamentView tournament={tournament}>
				{places.items.length > 0 ? (
					<Part title="Final places">
						<Standings
							label="Final places"
							rounds={tournament.rounds}
							showRound
							standings={places.items}
						/>
						<PageLinks
							page={places.page}
							pages={places.pages}
							pathname={TOURNAMENT_PAGE}
							query={{ id }}
						/>
					</Part>
				) : null}
			</TournamentView>
		</>
	);
}

/** Battle of Titan.TF (titantf/titan#108). */
export default async function TournamentPage({
	searchParams,
}: {
	searchParams: Promise<{ id?: string; page?: string }>;
}) {
	const { id, page } = await searchParams;
	return (
		<PageContainer>
			<JsonLd data={breadcrumbList([{ name: TITLE, path: TOURNAMENT_PAGE }])} />
			{id ? (
				<Results id={id} page={pageParam(page)} />
			) : (
				<>
					<PageHeader
						actions={<ManageTournaments />}
						description={DESCRIPTION}
						title={TITLE}
					/>
					<TournamentHub initial={await apiGet<Hub>(TOURNAMENTS_PATH)} />
				</>
			)}
		</PageContainer>
	);
}
