"use client";

import type { CrashPastRound, CrashSeat } from "@hype/contracts/crash";
import {
	CRASH_TABLE_NAMES,
	CRASH_TABLES,
	type CrashTable,
	crashText,
	isCrashTable,
} from "@hype/contracts/crash-rules";
import Link from "next/link";

import { CurrencyAmount } from "@/components/core/currency-amount";
import { RelativeTime } from "@/components/site/relative-time";
import { CRASH_KEY } from "@/lib/live/query-keys";
import { CursorList, useCursorList } from "../cursor-list";
import { countLabel } from "../format";
import { SAMPLE_DATE, sampleHex } from "../samples";
import { HISTORY_ROW, TableHistory } from "../tables/history";
import { CrashMark, roundName } from "./crash-mark";

const LIMIT = 25;

/** Layout only (never shown): bets while the list loads. */
const SAMPLE_SEATS: CrashSeat[] = Array.from({ length: 8 }, (_, n) => ({
	auto: null,
	cashout: null,
	coins: 10,
	crash: 200,
	id: `sample-seat-${n}`,
	number: 480 - n,
	payout: 0,
	settledAt: SAMPLE_DATE,
	status: "settled",
	table: "scrap",
}));

/** Layout only (never shown): rounds while the list loads. */
const SAMPLE_ROUNDS: CrashPastRound[] = Array.from({ length: 8 }, (_, n) => ({
	coins: 120,
	crash: 200,
	hash: sampleHex(64),
	number: 480 - n,
	payout: 72,
	players: 3,
	settledAt: SAMPLE_DATE,
	table: "scrap",
}));

/** "Cashed out at 2.00x", "Given back", "Running" or "No win". */
function seatWords({ cashout, status }: CrashSeat): string {
	if (status === "refunded") {
		return "Given back";
	}
	if (cashout !== null) {
		return `Cashed out at ${crashText(cashout)}`;
	}
	return status === "open" ? "Not over yet" : "No win";
}

function SeatRow({ seat }: { seat: CrashSeat }) {
	return (
		<li className={HISTORY_ROW}>
			{seat.crash === null ? null : <CrashMark crash={seat.crash} />}
			<span className="font-medium">{roundName(seat.table, seat.number)}</span>
			<span className="min-w-0 flex-1 basis-40 text-muted-foreground">
				{seatWords(seat)}
			</span>
			<span className="text-muted-foreground">
				Bet <CurrencyAmount amount={seat.coins} currency="luckycoins" />
			</span>
			{seat.status !== "refunded" && seat.payout > 0 ? (
				<span className="font-medium text-success">
					Paid <CurrencyAmount amount={seat.payout} currency="luckycoins" />
				</span>
			) : null}
			{seat.settledAt ? (
				<span className="text-muted-foreground text-xs">
					<RelativeTime date={seat.settledAt} />
				</span>
			) : null}
		</li>
	);
}

function MyBets() {
	const list = useCursorList<CrashSeat>({
		limit: LIMIT,
		path: "/api/casino/crash/mine",
		queryKey: [...CRASH_KEY, "mine"],
	});
	return (
		<CursorList
			emptyDescription="Your bets show up here."
			emptyTitle="You have no crash bets yet"
			errorTitle="Couldn't load your bets"
			label="Loading your bets"
			list={list}
			sample={SAMPLE_SEATS}
		>
			{(seats) => (
				<ul className="space-y-2">
					{seats.map((seat) => (
						<SeatRow key={seat.id} seat={seat} />
					))}
				</ul>
			)}
		</CursorList>
	);
}

function RoundRow({ round }: { round: CrashPastRound }) {
	return (
		<li className={HISTORY_ROW}>
			<CrashMark crash={round.crash} />
			<span className="font-medium">
				{roundName(round.table, round.number)}
			</span>
			<span className="min-w-0 flex-1 basis-40 text-muted-foreground">
				{countLabel(round.players, "player", "players")}
			</span>
			<span className="text-muted-foreground">
				Bets <CurrencyAmount amount={round.coins} currency="luckycoins" />
			</span>
			<span>
				Paid <CurrencyAmount amount={round.payout} currency="luckycoins" />
			</span>
			<span className="text-muted-foreground text-xs">
				<RelativeTime date={round.settledAt} />
			</span>
			<Link
				className="underline underline-offset-2"
				href={`/arcade/crash/fair?hash=${round.hash}`}
			>
				Check
			</Link>
		</li>
	);
}

function TableRounds({ table }: { table: CrashTable }) {
	const list = useCursorList<CrashPastRound>({
		limit: LIMIT,
		params: { table },
		path: "/api/casino/crash/history",
		queryKey: [...CRASH_KEY, "history", table],
	});
	return (
		<CursorList
			emptyDescription="A round is listed here after its crash."
			emptyTitle="No rounds at this table yet"
			errorTitle="Couldn't load the rounds"
			label="Loading the rounds"
			list={list}
			sample={SAMPLE_ROUNDS}
		>
			{(rounds) => (
				<ul className="space-y-2">
					{rounds.map((round) => (
						<RoundRow key={round.number} round={round} />
					))}
				</ul>
			)}
		</CursorList>
	);
}

/** The viewer's bets, or every round of a table (`?show=refined`). */
export function CrashHistory() {
	return (
		<TableHistory
			first="scrap"
			isTable={isCrashTable}
			names={CRASH_TABLE_NAMES}
			tables={CRASH_TABLES}
			yours={<MyBets />}
			yoursLabel="Your bets"
		>
			{(table) => <TableRounds table={table} />}
		</TableHistory>
	);
}
