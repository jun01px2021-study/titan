"use client";

import type { RhythmPlayed } from "@hype/contracts/rhythm";
import { type RhythmResult, rhythmPayout } from "@hype/contracts/rhythm-rules";
import { Button } from "@hype/ui/components/button";
import { Spinner } from "@hype/ui/components/spinner";
import { useState } from "react";

import { CurrencyAmount } from "@/components/core/currency-amount";
import { setRhythmDelay, useRhythmDelay } from "./rhythm-keep";
import { usualOffset } from "./rhythm-run";
import { offsetText, PAY_ROWS, reasonText, scoreText } from "./words";

/** Coins a round is played for; without them the table says only the shares. */
interface Stake {
	/** No profit left today, or the timing was too exact. */
	atMostStake: boolean;
	coins: number;
}

/** What a score pays, with the row that was reached lit up. */
export function PayTable({ score, stake }: { score?: number; stake?: Stake }) {
	const reached =
		score === undefined
			? undefined
			: PAY_ROWS.find((row) => score >= row.score);
	return (
		<dl className="rhythm-pays">
			{PAY_ROWS.map((row) => {
				const pays = stake
					? rhythmPayout(stake.coins, row.score, stake.atMostStake)
					: 0;
				return (
					<div data-reached={row === reached ? "" : undefined} key={row.from}>
						<dt>{row.from}</dt>
						<dd>
							{pays > 0 ? (
								<CurrencyAmount amount={pays} currency="luckycoins" />
							) : null}
							{stake && pays === 0 ? "Nothing" : null}
							{stake ? null : row.pays}
						</dd>
					</div>
				);
			})}
		</dl>
	);
}

/** Before a round: what to do and what it pays for the coins picked below. */
export function ReadyPanel({ stake }: { stake: Stake }) {
	return (
		<div className="rhythm-panel">
			<h2>Hit every note on the line</h2>
			<p>
				Press D F J K or the arrow keys, or tap the lanes. The notes come down
				for 40 seconds, on the beat.
			</p>
			<PayTable stake={stake} />
		</div>
	);
}

export function CountingPanel() {
	return (
		<div className="rhythm-panel" role="status">
			<Spinner className="mx-auto size-8" />
			<p>Counting your hits.</p>
		</div>
	);
}

/** Another window or device plays this round; its result comes from there. */
export function ElsewherePanel({ onCheck }: { onCheck: () => void }) {
	return (
		<div className="rhythm-panel" role="status">
			<h2>Not played here</h2>
			<p>
				No key was pressed in this window, so it sends no result. If you play
				the round in another window, the result comes from there.
			</p>
			<Button onClick={onCheck} size="lg">
				Look again
			</Button>
		</div>
	);
}

function Counts({
	extra,
	good,
	missed,
	perfect,
}: Pick<RhythmPlayed, "extra" | "good" | "missed" | "perfect">) {
	return (
		<dl className="rhythm-counts">
			<div>
				<dt>Perfect</dt>
				<dd>{perfect}</dd>
			</div>
			<div>
				<dt>Good</dt>
				<dd>{good}</dd>
			</div>
			<div>
				<dt>Missed</dt>
				<dd>{missed}</dd>
			</div>
			<div>
				<dt>Extra presses</dt>
				<dd>{extra}</dd>
			</div>
		</dl>
	);
}

/** Below this the ear does not notice, so nothing is said about the delay. */
const DELAY_WORTH_MS = 15;

function UsualTiming({ offsets }: Pick<RhythmResult, "offsets">) {
	const delay = useRhythmDelay();
	const [set, setSet] = useState(false);
	const usual = usualOffset(offsets);
	if (usual === null) {
		return null;
	}
	return (
		<>
			<p>
				{usual === 0
					? "Your hits are on the beat."
					: `Your hits are usually ${offsetText(usual)}.`}
			</p>
			{set ? <p>The sound delay is set to {delay} ms.</p> : null}
			{!set && Math.abs(usual) >= DELAY_WORTH_MS && delay + usual >= 0 ? (
				<Button
					onClick={() => {
						setRhythmDelay(delay + usual);
						setSet(true);
					}}
					size="lg"
					variant="secondary"
				>
					Set the sound delay to fit
				</Button>
			) : null}
		</>
	);
}

/** After a practice round, scored here: nothing is kept and nothing is paid. */
export function PracticePanel({ result }: { result: RhythmResult }) {
	return (
		<div className="rhythm-panel" role="status">
			<h2>Practice: {scoreText(result.score)}</h2>
			<Counts {...result} />
			<PayTable score={result.score} />
			<UsualTiming offsets={result.offsets} />
		</div>
	);
}

/** After a round, with what the server counted and paid. */
export function ResultPanel({ round }: { round: RhythmPlayed }) {
	const reason = reasonText(round);
	const played = round.outcome === "played";
	return (
		<div className="rhythm-panel" role="status">
			<h2>{played ? scoreText(round.score) : "Round over"}</h2>
			<p className="rhythm-payout">
				{round.payout > 0 ? (
					<>
						You get{" "}
						<CurrencyAmount amount={round.payout} currency="luckycoins" />
					</>
				) : (
					"No coins this time"
				)}
			</p>
			{played ? <Counts {...round} /> : null}
			{reason ? <p>{reason}</p> : null}
			{played ? (
				<PayTable
					score={round.score}
					stake={{
						atMostStake: round.tooExact || round.capped,
						coins: round.coins,
					}}
				/>
			) : null}
		</div>
	);
}
