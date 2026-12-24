import {
	type ArcadeBoardGame,
	type ArcadeGameBoard,
	isArcadeBoardGame,
} from "@hype/contracts/arcade-boards";
import { buttonVariants } from "@hype/ui/components/button";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AdultOnly } from "@/components/age/adult-only";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { PageHeader } from "@/components/site/page-header";
import { ArcadeGameNav } from "@/components/stats/arcade-game-nav";
import { ArcadeGameTable } from "@/components/stats/arcade-game-table";
import {
	ARCADE_BOARD_INFO,
	ARCADE_BOARDS_PATH,
	arcadeBoardPath,
	arcadeGamePath,
} from "@/config/arcade-boards";
import { apiGetPublic } from "@/lib/api";
import { orNotFound } from "@/lib/page-read";
import { pageMetadata } from "@/lib/seo";

/** The API answers from its cache and allows 60 s more. */
const REVALIDATE = 60;

interface Props {
	params: Promise<{ game: string }>;
}

/** The game in the address, or the not-found page. */
async function gameOf(params: Props["params"]): Promise<ArcadeBoardGame> {
	const { game } = await params;
	return isArcadeBoardGame(game) ? game : notFound();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const game = await gameOf(params);
	const { description, name } = ARCADE_BOARD_INFO[game];
	return pageMetadata({
		description: `${name} leaderboard on Titan. ${description}`,
		path: arcadeBoardPath(game),
		title: `${name} leaderboard`,
	});
}

export default async function ArcadeGameLeaderboardPage({ params }: Props) {
	const game = await gameOf(params);
	const { chance, description, name } = ARCADE_BOARD_INFO[game];
	const board = await orNotFound(
		apiGetPublic<ArcadeGameBoard>(
			`/api/stats/leaderboards/arcade/${game}`,
			{},
			{ revalidate: REVALIDATE }
		)
	);
	const play = (
		<Link
			className={buttonVariants({ size: "sm", variant: "outline" })}
			href={arcadeGamePath(game) as Route}
		>
			Play {name}
		</Link>
	);
	return (
		<>
			<JsonLd
				data={breadcrumbList([
					{ name: "Leaderboards", path: "/leaderboards" },
					{ name: "Arcade", path: ARCADE_BOARDS_PATH },
					{ name, path: arcadeBoardPath(game) },
				])}
			/>
			<PageHeader
				actions={chance ? <AdultOnly>{play}</AdultOnly> : play}
				description={description}
				title={name}
			/>
			<ArcadeGameNav current={game} />
			<ArcadeGameTable board={board} />
		</>
	);
}
