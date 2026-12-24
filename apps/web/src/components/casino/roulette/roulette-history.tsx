"use client";

import type { RoulettePastRound, RouletteSeat } from "@hype/contracts/roulette";
import {
	isRouletteTable,
	ROULETTE_TABLE_NAMES,
	ROULETTE_TABLES,
	type RouletteTable,
} from "@hype/contracts/roulette-rules";
import { ToggleGroup, ToggleGroupItem } from "@hype/ui/components/toggle-group";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { CurrencyAmount } from "@/components/core/currency-amount";
import { RelativeTime } from "@/components/site/relative-time";
import { useMe } from "@/hooks/use-me";
import { ROULETTE_KEY } from "@/lib/live/query-keys";
import { CursorList, useCursorList } from "../cursor-list";
import { countLabel } from "../format";
import { SAMPLE_DATE, sampleHex } from "../samples";
import { betWords, Pocket, roundName } from "./pocket";

const LIMIT = 25;
const ROW =
	"flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-card p-3 text-sm";

/** Layout only (never shown): bets while the list loads. */
const SAMPLE_SEATS: RouletteSeat[] = Array.from({ length: 8 }, (_, n) => ({
	bets: [{ coins: 10, payout: 0, spot: "red" }],
	coins: 10,
	id: `sample-seat-${n}`,
	number: 480 - n,
	payout: 0,
	pocket: 17,
	settledAt: SAMPLE_DATE,
	status: "settled",
	table: "scrap",
}));

/** Layout only (never shown): rounds while the list loads. */
const SAMPLE_ROUNDS: RoulettePastRound[] = Array.from(
	{ length: 8 },
	(_, n) => ({
		coins: 120,
		hash: sampleHex(64),
		number: 480 - n,
		payout: 72,
		players: 3,
		pocket: 17,
		settledAt: SAMPLE_DATE,
		table: "scrap",
	})
);

function SeatRow({ seat }: { seat: RouletteSeat }) {
	const refunded = seat.status === "refunded";
	return (
		<li className={ROW}>
			{seat.pocket === null ? null : <Pocket pocket={seat.pocket} />}
			<span className="font-medium">{roundName(seat.table, seat.number)}</span>
			<span className="min-w-0 flex-1 basis-40 text-muted-foreground">
				{betWords(seat.bets)}
			</span>
			<span className="text-muted-foreground">
				Bet <CurrencyAmount amount={seat.coins} currency="luckycoins" />
			</span>
			{refunded ? <span>Given back</span> : null}
			{!refunded && seat.payout > 0 ? (
				<span className="font-medium text-success">
					Paid <CurrencyAmount amount={seat.payout} currency="luckycoins" />
				</span>
			) : null}
			{!refunded && seat.payout === 0 ? <span>No win</span> : null}
			{seat.settledAt ? (
				<span className="text-muted-foreground text-xs">
					<RelativeTime date={seat.settledAt} />
				</span>
			) : null}
		</li>
	);
}

function MyBets() {
	const list = useCursorList<RouletteSeat>({
		limit: LIMIT,
		path: "/api/casino/roulette/mine",
		queryKey: [...ROULETTE_KEY, "mine"],
	});
	return (
		<CursorList
			emptyDescription="Your bets show up here after the spin."
			emptyTitle="You have no roulette bets yet"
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

function RoundRow({ round }: { round: RoulettePastRound }) {
	return (
		<li className={ROW}>
			<Pocket pocket={round.pocket} />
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
				href={`/arcade/roulette/fair?hash=${round.hash}`}
			>
				Check
			</Link>
		</li>
	);
}

function TableRounds({ table }: { table: RouletteTable }) {
	const list = useCursorList<RoulettePastRound>({
		limit: LIMIT,
		params: { table },
		path: "/api/casino/roulette/history",
		queryKey: [...ROULETTE_KEY, "history", table],
	});
	return (
		<CursorList
			emptyDescription="A round is listed here after its spin."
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

const ITEM = "h-9 aria-pressed:bg-brand aria-pressed:text-brand-foreground";

/** The viewer's bets, or every round of a table (`?show=refined`). */
export function RouletteHistory() {
	const me = useMe();
	const signedIn = Boolean(me.data);
	const asked = useSearchParams().get("show");
	const fallback = signedIn ? "yours" : "scrap";
	const show = isRouletteTable(asked) ? asked : fallback;
	return (
		<div className="space-y-4">
			<ToggleGroup
				aria-label="Which rounds"
				className="flex-wrap"
				onValueChange={(value) => {
					const [next] = value as string[];
					if (next) {
						window.history.replaceState(null, "", `?show=${next}`);
					}
				}}
				value={[show]}
				variant="outline"
			>
				{signedIn ? (
					<ToggleGroupItem className={ITEM} value="yours">
						Your bets
					</ToggleGroupItem>
				) : null}
				{ROULETTE_TABLES.map((table) => (
					<ToggleGroupItem className={ITEM} key={table} value={table}>
						{ROULETTE_TABLE_NAMES[table]}
					</ToggleGroupItem>
				))}
			</ToggleGroup>
			{show === "yours" ? <MyBets /> : <TableRounds table={show} />}
		</div>
	);
}
