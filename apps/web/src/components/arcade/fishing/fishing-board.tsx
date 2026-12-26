"use client";

/** The week's heaviest catches, one for each player. */
import type { FishingBoardRow } from "@hype/contracts/fishing";
import { fishingCatch } from "@hype/contracts/fishing-catches";
import { formatGrams } from "@hype/contracts/fishing-rules";
import { Button } from "@hype/ui/components/button";
import { Skeleton } from "@hype/ui/components/skeleton";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@hype/ui/components/table";
import { ResetClock } from "@/components/core/reset-clock";
import { PlayerCell } from "@/components/stats/player-cell";
import { CatchArt } from "./fishing-art";
import { useFishingBoard } from "./use-fishing";

const WAITING = [0, 1, 2, 3, 4] as const;

function Row({ mine, row }: { mine: boolean; row: FishingBoardRow }) {
	const { name } = fishingCatch(row.catchId);
	return (
		<TableRow className="op-row" data-mine={mine ? "" : undefined}>
			<TableCell className="w-9 text-right tabular-nums">{row.rank}</TableCell>
			<TableCell className="w-full max-w-0">
				<PlayerCell player={row.player} showLevel={false} />
			</TableCell>
			<TableCell className="w-28 text-right">
				<span className="op-row-catch">
					<span className="tabular-nums">
						<b>{formatGrams(row.grams)}</b>
						<span className="op-soft">{name}</span>
					</span>
					<CatchArt className="size-8" of={row.catchId} />
				</span>
			</TableCell>
		</TableRow>
	);
}

export function FishingBoardList() {
	const { data, isError, isPending, isRefetching, refetch } = useFishingBoard();
	const mine = data?.me?.player.steamId;
	const inTop = data?.rows.some(({ player }) => player.steamId === mine);
	return (
		<div className="op-board">
			<p className="op-soft">
				Each player's heaviest catch of the week. It starts again on{" "}
				<ResetClock weekday={1} />.
			</p>
			{isPending ? (
				<div aria-busy className="space-y-2" role="status">
					<span className="sr-only">Loading the week's catches</span>
					{WAITING.map((i) => (
						<Skeleton className="h-9 w-full" key={i} />
					))}
				</div>
			) : null}
			{isError && !data ? (
				<div className="op-empty">
					<p>The week's catches could not be loaded.</p>
					<Button
						className="op-sell"
						disabled={isRefetching}
						onClick={() => {
							refetch().catch(() => undefined);
						}}
					>
						Try again
					</Button>
				</div>
			) : null}
			{data && data.rows.length === 0 ? (
				<p className="op-empty">
					Nobody has landed anything this week. Be the first.
				</p>
			) : null}
			{data && data.rows.length > 0 ? (
				<Table>
					<caption className="sr-only">Heaviest catches this week</caption>
					<TableHeader>
						<TableRow>
							<TableHead className="text-right">#</TableHead>
							<TableHead>Player</TableHead>
							<TableHead className="text-right">Catch</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{data.rows.map((row) => (
							<Row
								key={row.player.steamId}
								mine={row.player.steamId === mine}
								row={row}
							/>
						))}
						{data.me && !inTop ? <Row mine row={data.me} /> : null}
					</TableBody>
				</Table>
			) : null}
		</div>
	);
}
