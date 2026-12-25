"use client";

import type { PokerView } from "@hype/contracts/poker";
import { POKER_LIMITS, POKER_SEATS } from "@hype/contracts/poker-rules";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";

import { SfxToggle } from "@/components/core/micro/sfx-toggle";
import { useMe } from "@/hooks/use-me";
import { formatNumber } from "@/lib/format";
import { TableRoundPanel } from "../tables/round-panel";
import { ActionBar } from "./action-bar";
import { potsAt, shownTable } from "./table-state";
import { TableSurface } from "./table-surface";
import { useLostChair, useOwnCards, useTableNews } from "./use-poker";

function TableHead({ view }: { view: PokerView }) {
	const { big, max, min, small } = POKER_LIMITS[view.table];
	return (
		<div className="flex items-start justify-between gap-2">
			<p className="min-w-0 text-muted-foreground text-xs">
				Texas hold'em without a limit. Blinds {formatNumber(small)} and{" "}
				{formatNumber(big)}, sit down with {formatNumber(min)} to{" "}
				{formatNumber(max)}.{" "}
				<Link
					className="underline underline-offset-2"
					href={"/docs/casino/poker" as Route}
				>
					How to play
				</Link>
			</p>
			<SfxToggle />
		</div>
	);
}

/** One table: the board, six chairs and what to do now. Mounted per table. */
export function PokerTableView({
	clockOffset,
	view,
}: {
	clockOffset: number;
	view: PokerView;
}) {
	const { mine, round, table } = view;
	const me = useMe();
	const shown = shownTable(view);
	const { chairs, number } = shown;
	const cards = useOwnCards({
		number,
		playing: round.playing,
		seat: mine === null ? null : (chairs[mine] ?? null),
		table,
	});
	useTableNews(view, cards);
	const { leaves, lost } = useLostChair(mine);
	const [picked, setPicked] = useState<number | null>(null);
	if (mine !== null && picked !== null) {
		setPicked(null);
	}
	const canSit = Boolean(me.data) && mine === null;
	return (
		<div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
			<div className="min-w-0 space-y-4">
				<TableSurface
					cards={cards}
					clockOffset={clockOffset}
					head={<TableHead view={view} />}
					onPick={canSit ? setPicked : null}
					picked={picked}
					shown={shown}
					view={view}
				/>
				<ActionBar
					cards={cards}
					clockOffset={clockOffset}
					lost={lost}
					onLeave={leaves}
					onPick={setPicked}
					picked={picked}
					view={view}
				/>
			</div>
			<TableRoundPanel
				fairPath="/arcade/poker/fair"
				hashLabel="Hash of the deck"
				note="The deck is shuffled before the cards are dealt. After the hand you can"
				round={{
					coins: potsAt(round.seats, true).total,
					hash: round.hash,
					number: round.number,
					publicSeed: round.publicSeed,
				}}
				title="Hand"
			>
				<p className="text-muted-foreground">
					{round.seats.length === 0
						? "Nobody sits at this table yet."
						: `${round.seats.length} of ${POKER_SEATS} chairs taken.`}{" "}
					<Link
						className="underline underline-offset-2"
						href={"/arcade/poker/practice" as Route}
					>
						Practice against bots
					</Link>
				</p>
			</TableRoundPanel>
		</div>
	);
}
