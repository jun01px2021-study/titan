"use client";

import type {
	ArcadeGameBoard,
	ArcadePotGame,
	ClimbBestRow,
	CoinflipsBoardRow,
	FarmBoardRow,
	FortuneBoardRow,
	JackpotBoardRow,
	PotBoardRow,
} from "@hype/contracts/arcade-boards";
import type { PlayerRef } from "@hype/contracts/stats";

import { ClassIcon } from "@/components/core/class-icon";
import { Credits } from "@/components/core/num";
import { ViewerDate } from "@/components/core/viewer-date";
import { classTitle } from "@/components/tf2/classes";
import { ARCADE_BOARD_INFO } from "@/config/arcade-boards";

import { type Column, DataTable } from "./data-table";
import {
	mine,
	num,
	player,
	rank,
	useMySteamId,
	wideOnly,
} from "./leaderboard-tables";

const money = (cents: number | null) => <Credits cents={cents ?? 0} />;

/** The figures of a game, between the player and the end of the row. */
const COINFLIPS: Column<CoinflipsBoardRow>[] = [
	num("wins", "Won", (r) => r.wins),
	num("losses", "Lost", (r) => r.losses),
];

const JACKPOT: Column<JackpotBoardRow>[] = [
	num("wins", "Won", (r) => r.wins),
	num("coins", "Lucky coins", (r) => r.coins),
	wideOnly(num("items", "Items won", (r) => r.itemsCents, money)),
];

const pots = (won: string): Column<PotBoardRow>[] => [
	num("wins", won, (r) => r.wins),
	wideOnly(num("best", "Biggest pot", (r) => r.bestCents, money)),
	num("total", "Total pots", (r) => r.totalCents, money),
];

const POT_WINS: Readonly<Record<ArcadePotGame, string>> = {
	breakthesafe: "Safes",
	lottery: "Lotteries",
};

const FARM: Column<FarmBoardRow>[] = [num("crops", "Crops", (r) => r.harvests)];

// The floor decides the order, so it comes first and is in view on a phone.
const CLIMB: Column<ClimbBestRow>[] = [
	num("floor", "Floor", (r) => r.floor),
	{
		cell: (r) => (
			<span className="inline-flex items-center gap-2">
				<ClassIcon className="size-6" tfClass={r.cls} />
				<span className="sr-only sm:not-sr-only">{classTitle(r.cls)}</span>
			</span>
		),
		header: "Class",
		id: "class",
		sort: (r) => classTitle(r.cls),
	},
	wideOnly({
		align: "right",
		cell: (r) => <ViewerDate at={r.reachedAt} />,
		header: "Reached",
		id: "reached",
		sort: (r) => r.reachedAt,
	}),
];

const FORTUNE: Column<FortuneBoardRow>[] = [
	num("stars", "Stars", (r) => r.stars),
	num("maps", "Maps done", (r) => r.mapsDone),
	wideOnly({
		cell: (r) => r.map,
		header: "Now building",
		id: "map",
		sort: (r) => r.map,
	}),
];

function BoardTable<Row extends { player: PlayerRef; rank: number }>({
	columns,
	game,
	rows,
}: {
	columns: Column<Row>[];
	game: ArcadeGameBoard["game"];
	rows: Row[];
}) {
	const me = useMySteamId();
	const { empty, name } = ARCADE_BOARD_INFO[game];
	return (
		<DataTable
			caption={`${name} leaderboard`}
			columns={[rank<Row>(), player<Row>(me), ...columns]}
			defaultSort={{ id: "rank" }}
			empty={empty}
			key={game}
			name={`arcade-${game}`}
			noun="players"
			pageSize={25}
			rowClassName={mine(me)}
			rowKey={(row) => row.player.steamId}
			rows={rows}
		/>
	);
}

/** The board of one arcade game, with the figures that game has. */
export function ArcadeGameTable({ board }: { board: ArcadeGameBoard }) {
	switch (board.game) {
		case "climb":
			return (
				<BoardTable columns={CLIMB} game={board.game} rows={board.items} />
			);
		case "coinflips":
			return (
				<BoardTable columns={COINFLIPS} game={board.game} rows={board.items} />
			);
		case "farm":
			return <BoardTable columns={FARM} game={board.game} rows={board.items} />;
		case "fortune":
			return (
				<BoardTable columns={FORTUNE} game={board.game} rows={board.items} />
			);
		case "jackpot":
			return (
				<BoardTable columns={JACKPOT} game={board.game} rows={board.items} />
			);
		default:
			return (
				<BoardTable
					columns={pots(POT_WINS[board.game])}
					game={board.game}
					rows={board.items}
				/>
			);
	}
}
