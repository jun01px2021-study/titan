"use client";

import type { RouletteSeat, RouletteView } from "@hype/contracts/roulette";
import {
	mergeRouletteBets,
	ROULETTE_LIMITS,
	type RouletteStake,
	rouletteTotal,
} from "@hype/contracts/roulette-rules";
import { Card, CardContent } from "@hype/ui/components/card";
import { Toggle } from "@hype/ui/components/toggle";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { CurrencyAmount } from "@/components/core/currency-amount";
import { SfxToggle } from "@/components/core/micro/sfx-toggle";
import { useMe } from "@/hooks/use-me";
import { useNow } from "@/hooks/use-now";
import { announce } from "@/lib/a11y";
import { formatNumber } from "@/lib/format";
import { playSfx } from "@/lib/sfx";
import { toast } from "@/lib/toast";
import { pocketWords, ROULETTE_CHIPS, slipError } from "./board";
import { Pocket } from "./pocket";
import { RouletteBoard } from "./roulette-board";
import { RouletteWheel } from "./roulette-wheel";
import { RoundPanel } from "./round-panel";
import { SlipBar } from "./slip-bar";
import { useBettingClosed, useLanded, usePlaceBets } from "./use-roulette";

const LIMIT_TOAST = "roulette-limit";

/** Counts down to the spin; the first bet of a round starts it. */
function SpinClock({
	clockOffset,
	spinAt,
}: {
	clockOffset: number;
	spinAt: string | null;
}) {
	const now = useNow(250);
	if (spinAt === null) {
		return "The first bet starts the clock";
	}
	const left = Math.ceil((Date.parse(spinAt) - clockOffset - now) / 1000);
	return left > 0 ? `Spins in ${left} s` : "No more bets";
}

/** What the last round gave the viewer. */
function MyResult({ seat }: { seat: RouletteSeat }) {
	if (seat.payout === 0) {
		return (
			<p className="text-center text-muted-foreground">
				No win on your last bets.
			</p>
		);
	}
	return (
		<p className="text-center font-medium text-success">
			Your bets paid{" "}
			<CurrencyAmount amount={seat.payout} currency="luckycoins" />
		</p>
	);
}

/** The numbers the ball landed on lately. */
function LastNumbers({ rounds }: { rounds: RouletteView["last"] }) {
	if (rounds.length === 0) {
		return null;
	}
	return (
		<ol
			aria-label="Last numbers, newest first"
			className="flex h-7 flex-wrap justify-center gap-1 overflow-hidden"
		>
			{rounds.map(({ number, pocket }) => (
				<li key={number}>
					<Pocket pocket={pocket} />
				</li>
			))}
		</ol>
	);
}

/** Tells the result once the wheel has stopped, never on the first view. */
function useTellResult(
	landed: number,
	pocket: number | null,
	seat: RouletteSeat | null
) {
	const told = useRef(landed);
	const payout = seat?.payout ?? 0;
	useEffect(() => {
		if (told.current === landed || pocket === null) {
			return;
		}
		told.current = landed;
		const won = payout > 0 ? ` Your bets paid ${payout} lucky coins.` : "";
		announce(`The ball landed on ${pocketWords(pocket)}.${won}`);
		playSfx(payout > 0 ? "reveal" : "tick");
	}, [landed, payout, pocket]);
}

/** One table: its wheel, its board and the slip. Mounted per table. */
export function RouletteTableView({
	clockOffset,
	view,
}: {
	clockOffset: number;
	view: RouletteView;
}) {
	const { last, mine, mineLast, round, table } = view;
	const me = useMe();
	const [newest] = last;
	const newestNumber = newest?.number ?? 0;
	const landed = useLanded(newestNumber);
	const turning = newestNumber !== landed;
	const shown = last.filter(({ number }) => number <= landed);
	const pocket = shown[0]?.pocket ?? null;
	const lastSeat = mineLast?.number === newest?.number ? mineLast : null;
	const closed = useBettingClosed(round.spinAt, clockOffset);

	const [between, setBetween] = useState(false);
	const [chip, setChip] = useState(ROULETTE_CHIPS[table][1] ?? 1);
	// What each tap added, so Undo takes back one tap.
	const [taps, setTaps] = useState<(readonly RouletteStake[])[]>([]);
	const slip = mergeRouletteBets(taps.flat());
	const place = usePlaceBets(() => {
		setTaps([]);
		playSfx("coin");
	});
	useTellResult(landed, pocket, lastSeat);

	const locked = turning || closed || place.isPending;
	const placed = mine?.bets ?? [];
	// The chips stay on the board until the wheel has stopped.
	const onBoard = turning ? (lastSeat?.bets ?? []) : placed;
	const balance = me.data?.balances.luckycoins ?? null;
	const { max, min, round: roundMax } = ROULETTE_LIMITS[table];
	const perSpot = `${formatNumber(min)} to ${formatNumber(max)} on a spot`;
	const limits = `${perSpot}, at most ${formatNumber(roundMax)} a round.`;

	const add = (stakes: readonly RouletteStake[]) => {
		const error = slipError({ add: stakes, balance, placed, slip, table });
		if (error) {
			toast.error(error, { id: LIMIT_TOAST });
			return;
		}
		playSfx("tick");
		setTaps((before) => [...before, stakes]);
	};
	const repeat = mineLast?.bets.map(({ coins, spot }) => ({ coins, spot }));

	return (
		<div className="grid grid-cols-1 gap-4 lg:grid-cols-[20rem_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
			<Card>
				<CardContent className="space-y-4">
					<RouletteWheel
						pocket={newest?.pocket ?? null}
						round={newestNumber}
						turning={turning}
					>
						{pocket === null || turning ? null : (
							<Pocket className="h-12 min-w-14 text-2xl" pocket={pocket} />
						)}
						<p
							className="mt-1.5 max-w-28 text-muted-foreground text-xs"
							suppressHydrationWarning
						>
							{turning ? (
								"The wheel is turning"
							) : (
								<SpinClock clockOffset={clockOffset} spinAt={round.spinAt} />
							)}
						</p>
					</RouletteWheel>
					<div className="min-h-5">
						{lastSeat && !turning ? <MyResult seat={lastSeat} /> : null}
					</div>
					<LastNumbers rounds={shown} />
				</CardContent>
			</Card>
			<div className="min-w-0 space-y-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
				<Card>
					<CardContent className="space-y-3">
						<div className="flex flex-wrap items-center justify-end gap-2">
							<p className="min-w-0 basis-full text-muted-foreground text-xs sm:flex-1 sm:basis-0">
								{limits}{" "}
								<Link
									className="underline underline-offset-2"
									href={"/docs/casino/roulette" as Route}
								>
									What bets pay
								</Link>
							</p>
							<Toggle
								className="aria-pressed:bg-brand aria-pressed:text-brand-foreground"
								onPressedChange={setBetween}
								pressed={between}
								size="sm"
								variant="outline"
							>
								Between numbers
							</Toggle>
							<SfxToggle />
						</div>
						<RouletteBoard
							between={between}
							locked={locked}
							onBet={(spot) => add([{ coins: chip, spot }])}
							placed={onBoard}
							waiting={slip}
							won={turning ? null : pocket}
						/>
					</CardContent>
				</Card>
				<SlipBar
					busy={place.isPending}
					chip={chip}
					locked={locked}
					onChip={setChip}
					onClear={() => setTaps([])}
					onPlace={() =>
						place.mutate({
							bets: slip,
							round: round.number,
							table,
						})
					}
					onRepeat={
						repeat && placed.length === 0 && !turning ? () => add(repeat) : null
					}
					onUndo={() => setTaps((before) => before.slice(0, -1))}
					placed={rouletteTotal(placed)}
					signedIn={Boolean(me.data)}
					slip={slip}
					table={table}
				/>
			</div>
			<RoundPanel round={round} />
		</div>
	);
}
