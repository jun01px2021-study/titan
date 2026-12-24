"use client";

import type {
	BingoPastRound,
	BingoPrize,
	BingoSeat,
} from "@hype/contracts/bingo";
import Link from "next/link";

import { CurrencyAmount } from "@/components/core/currency-amount";
import { RelativeTime } from "@/components/site/relative-time";
import { BINGO_KEY } from "@/lib/live/query-keys";
import { CursorList, useCursorList } from "../cursor-list";
import { countLabel } from "../format";
import { SAMPLE_DATE, sampleHex } from "../samples";
import { HISTORY_ROW, TableHistory } from "../tables/history";
import { UserChip } from "../user-chip";

const LIMIT = 25;
const EVERY = ["all"] as const;
type Every = (typeof EVERY)[number];
const isEvery = (value: unknown): value is Every => value === "all";

/** Layout only (never shown): a player's draws while the list loads. */
const SAMPLE_SEATS: BingoSeat[] = Array.from({ length: 8 }, (_, n) => ({
	cards: [{ cells: [], number: 1 }],
	coins: 0,
	id: `sample-seat-${n}`,
	number: 480 - n,
	payout: 0,
	settledAt: SAMPLE_DATE,
	status: "settled",
	won: [],
}));

const SAMPLE_PRIZE: BingoPrize = {
	ball: 40,
	coins: 30,
	players: [],
	winners: 1,
};

/** Layout only (never shown): draws while the list loads. */
const SAMPLE_ROUNDS: BingoPastRound[] = Array.from({ length: 8 }, (_, n) => ({
	cards: 9,
	drawn: [],
	full: SAMPLE_PRIZE,
	hash: sampleHex(64),
	line: SAMPLE_PRIZE,
	number: 480 - n,
	players: 4,
	pot: { full: 45, house: 30, line: 15, total: 60 },
	settledAt: SAMPLE_DATE,
}));

const wonWords = (won: BingoSeat["won"]) =>
	won
		.map((prize) => (prize === "line" ? "first line" : "full card"))
		.join(", ");

function SeatRow({ seat }: { seat: BingoSeat }) {
	const settled = seat.status === "settled";
	return (
		<li className={HISTORY_ROW}>
			<span className="font-medium">Draw {seat.number}</span>
			<span className="min-w-0 flex-1 basis-40 text-muted-foreground">
				{countLabel(seat.cards.length, "card", "cards")}
				{seat.won.length > 0 ? `, ${wonWords(seat.won)}` : ""}
			</span>
			{seat.coins > 0 ? (
				<span className="text-muted-foreground">
					Paid <CurrencyAmount amount={seat.coins} currency="luckycoins" />
				</span>
			) : (
				<span className="text-muted-foreground">Free card</span>
			)}
			{settled && seat.payout > 0 ? (
				<span className="font-medium text-success">
					Won <CurrencyAmount amount={seat.payout} currency="luckycoins" />
				</span>
			) : null}
			{settled && seat.payout === 0 ? (
				<span>{seat.won.length > 0 ? "Empty pot" : "No win"}</span>
			) : null}
			{seat.status === "refunded" ? <span>Given back</span> : null}
			{seat.status === "open" ? <span>Not over yet</span> : null}
			{seat.settledAt ? (
				<span className="text-muted-foreground text-xs">
					<RelativeTime date={seat.settledAt} />
				</span>
			) : null}
		</li>
	);
}

function MyDraws() {
	const list = useCursorList<BingoSeat>({
		limit: LIMIT,
		path: "/api/casino/bingo/mine",
		queryKey: [...BINGO_KEY, "mine"],
	});
	return (
		<CursorList
			emptyDescription="Draws you have a card in show up here."
			emptyTitle="You have not played bingo yet"
			errorTitle="Couldn't load your draws"
			label="Loading your draws"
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

function Winners({ label, prize }: { label: string; prize: BingoPrize }) {
	const [first] = prize.players;
	const more = prize.winners - (first ? 1 : 0);
	return (
		<span className="flex flex-wrap items-center gap-x-2 gap-y-1">
			<span className="text-muted-foreground">{label}</span>
			{first ? <UserChip marks={false} user={first} /> : null}
			{more > 0 ? (
				<span className="text-muted-foreground">
					{first ? `and ${more} more` : countLabel(more, "player", "players")}
				</span>
			) : null}
			<CurrencyAmount amount={prize.coins} currency="luckycoins" />
		</span>
	);
}

function RoundRow({ round }: { round: BingoPastRound }) {
	return (
		<li className={HISTORY_ROW}>
			<span className="font-medium">Draw {round.number}</span>
			<span className="min-w-0 flex-1 basis-40 text-muted-foreground">
				{countLabel(round.players, "player", "players")},{" "}
				{countLabel(round.cards, "card", "cards")}
			</span>
			<Winners label="Line" prize={round.line} />
			<Winners label="Full card" prize={round.full} />
			<span className="text-muted-foreground text-xs">
				<RelativeTime date={round.settledAt} />
			</span>
			<Link
				className="underline underline-offset-2"
				href={`/arcade/bingo/fair?hash=${round.hash}`}
			>
				Check
			</Link>
		</li>
	);
}

function AllDraws() {
	const list = useCursorList<BingoPastRound>({
		limit: LIMIT,
		path: "/api/casino/bingo/history",
		queryKey: [...BINGO_KEY, "history"],
	});
	return (
		<CursorList
			emptyDescription="A draw is listed here when it is over."
			emptyTitle="No draws yet"
			errorTitle="Couldn't load the draws"
			label="Loading the draws"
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

/** The viewer's draws, or every draw (`?show=all`). */
export function BingoHistory() {
	return (
		<TableHistory
			first="all"
			isTable={isEvery}
			names={{ all: "All draws" }}
			tables={EVERY}
			yours={<MyDraws />}
			yoursLabel="Your draws"
		>
			{() => <AllDraws />}
		</TableHistory>
	);
}
