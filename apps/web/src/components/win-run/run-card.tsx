"use client";

import {
	WIN_RUN_TOP,
	winRunLossesLeft,
	winRunPrize,
} from "@hype/contracts/win-run";
import type { WinRunView } from "@hype/contracts/win-run-api";
import { prizeText } from "@hype/contracts/win-run-text";
import { Progress } from "@hype/ui/components/progress";

import { ConfirmButton } from "@/components/core/confirm-button";
import { countLabel, formatNumberFull } from "@/lib/format";

import { RunGames } from "./run-games";
import { useEndWinRun } from "./use-win-run";

function Reward({ label, value }: { label: string; value: string }) {
	return (
		<div className="flex flex-wrap justify-between gap-x-4">
			<dt className="text-muted-foreground">{label}</dt>
			<dd className="font-medium tabular-nums">{value}</dd>
		</div>
	);
}

/** The run that is going: wins, losses left, the rewards and its games. */
export function RunCard({ run }: { run: WinRunView }) {
	const end = useEndWinRun();
	const { games, id, losses, wins } = run;
	const now = winRunPrize(wins);
	const next = winRunPrize(wins + 1);
	return (
		<section
			aria-label="Your win run"
			className="space-y-5 rounded-xl bg-card p-5 sm:p-6"
		>
			<div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
				<p className="flex items-baseline gap-2">
					<span className="font-display font-extrabold text-6xl tabular-nums leading-none">
						{formatNumberFull(wins)}
					</span>
					<span className="text-lg text-muted-foreground">
						{wins === 1 ? "win" : "wins"}
					</span>
				</p>
				<p className="font-medium">
					{countLabel(winRunLossesLeft(losses), "loss", "losses")} left
				</p>
			</div>
			<Progress
				aria-label={`Wins of ${WIN_RUN_TOP}`}
				className="[&_[data-slot=progress-track]]:h-2"
				value={(wins / WIN_RUN_TOP) * 100}
			/>
			<dl className="space-y-1.5 text-sm">
				<Reward
					label="Reward now"
					value={now ? prizeText(now) : "Nothing yet"}
				/>
				{next ? (
					<Reward
						label={`With ${countLabel(wins + 1, "win")}`}
						value={prizeText(next)}
					/>
				) : null}
			</dl>
			{games.length > 0 ? (
				<RunGames games={games} />
			) : (
				<p className="text-muted-foreground text-sm">
					No game has counted yet. Play one that begins from now on.
				</p>
			)}
			<ConfirmButton
				busy={end.isPending}
				className="w-full sm:w-auto"
				confirmLabel="End the run"
				description={
					now
						? `You get ${prizeText(now)}. The run is over then.`
						: "You have no win yet, so you get nothing. The run still counts for this week."
				}
				onConfirm={() => end.mutate(id)}
				size="default"
				title="End this run?"
				variant="secondary"
			>
				{now ? "End it and get the reward" : "End the run"}
			</ConfirmButton>
		</section>
	);
}
