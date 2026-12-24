"use client";

import type { BingoView } from "@hype/contracts/bingo";
import {
	BINGO_CARD_COINS,
	BINGO_HOUSE_COINS,
	BINGO_HOUSE_PLAYERS,
	BINGO_MAX_CARDS,
} from "@hype/contracts/bingo-rules";
import { Card, CardContent } from "@hype/ui/components/card";
import { Skeleton } from "@hype/ui/components/skeleton";
import type { Route } from "next";
import Link from "next/link";

import { SfxToggle } from "@/components/core/micro/sfx-toggle";
import { CardArt } from "@/components/site/card-art";
import { QueryError } from "@/components/site/query-state";
import { useMe } from "@/hooks/use-me";
import { TableRoundPanel } from "../tables/round-panel";
import { BingoBuy } from "./bingo-buy";
import { BingoCaller } from "./bingo-caller";
import { BingoCardView } from "./bingo-card";
import { BingoLast } from "./bingo-last";
import { useBingo, useCallNumbers, useTellResult } from "./use-bingo";

const RULES = `The first card is free, more cost ${BINGO_CARD_COINS} lucky coins each, up to ${BINGO_MAX_CARDS}. All coins go into the pot, and the house adds ${BINGO_HOUSE_COINS} when ${BINGO_HOUSE_PLAYERS} or more play.`;

function Hall({ clockOffset, view }: { clockOffset: number; view: BingoView }) {
	const { last, mine, mineLast, round } = view;
	const me = useMe();
	const cards = mine?.cards ?? [];
	useCallNumbers(round, mine);
	useTellResult(last?.number ?? 0, mineLast);
	return (
		<div className="grid grid-cols-1 gap-4 lg:grid-cols-[24rem_minmax(0,1fr)]">
			<div className="space-y-4">
				<BingoCaller clockOffset={clockOffset} round={round} />
			</div>
			<div className="min-w-0 space-y-4">
				<Card>
					<CardContent className="space-y-4">
						<div className="flex flex-wrap items-center gap-2">
							<h2 className="flex-1 font-semibold text-lg">Your cards</h2>
							<SfxToggle />
						</div>
						{cards.length > 0 ? (
							<div className="bingo-cards">
								{cards.map((card) => (
									<BingoCardView
										card={card}
										drawn={round.drawn}
										key={card.number}
										lineOpen={round.line === null}
									/>
								))}
							</div>
						) : (
							<div className="flex flex-col items-center gap-3 py-4 text-center">
								<CardArt src="/art/site/bingo.svg" />
								<p className="max-w-sm text-muted-foreground">
									{me.data
										? "You have no card in this draw yet."
										: "Sign in to get a free card."}{" "}
									Cards mark themselves, so you can close the page and still
									win.
								</p>
							</div>
						)}
						<p className="text-muted-foreground text-sm">
							{RULES}{" "}
							<Link
								className="underline underline-offset-2"
								href={"/docs/casino/bingo" as Route}
							>
								How bingo works
							</Link>
						</p>
					</CardContent>
				</Card>
				<BingoBuy
					clockOffset={clockOffset}
					held={cards.length}
					key={round.number}
					round={round}
				/>
				<div className="grid gap-4 md:grid-cols-2">
					{last ? <BingoLast mine={mineLast} round={last} /> : null}
					<TableRoundPanel
						fairPath="/arcade/bingo/fair"
						hashLabel="Hash of the numbers"
						note="All 75 numbers are in their order before the first card. After the draw you can"
						round={{ ...round, coins: round.pot.total }}
						title="Draw"
					/>
				</div>
			</div>
		</div>
	);
}

/** Bingo (#220): one draw every half hour, the same for everybody. */
export function BingoGame({ initial }: { initial: BingoView | null }) {
	const { clockOffset, query } = useBingo(initial);
	const view = query.data;
	if (view) {
		return <Hall clockOffset={clockOffset} view={view} />;
	}
	if (query.error) {
		return (
			<QueryError
				error={query.error}
				onRetry={() => query.refetch()}
				title="Couldn't load the draw"
			/>
		);
	}
	return <Skeleton className="h-[40rem]" />;
}
