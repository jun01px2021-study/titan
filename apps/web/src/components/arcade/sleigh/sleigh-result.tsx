"use client";

/** How a run ended, and what became of it on the server. */
import {
	CheckIcon,
	CloudOffIcon,
	LoaderIcon,
	type LucideIcon,
	TrophyIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import { playRewardText } from "@/components/arcade/play-reward";
import { CurrencyText } from "@/components/core/currency-amount";
import { SteamSignInButton } from "@/components/site/steam-sign-in-button";
import { formatNumberFull } from "@/lib/format";
import { placeText } from "./sleigh-text";
import type { FinishedSleigh } from "./use-sleigh";
import type { SaveStatus } from "./use-sleigh-save";

export const SLEIGH_PATH = "/arcade/sleigh";

function Line({
	children,
	icon: Icon,
	spin = false,
}: {
	children: ReactNode;
	icon: LucideIcon;
	spin?: boolean;
}) {
	return (
		<p className="flex items-start gap-2 text-sm leading-snug" role="status">
			<Icon
				aria-hidden
				className={
					spin
						? "mt-0.5 size-4 shrink-0 motion-safe:animate-spin"
						: "mt-0.5 size-4 shrink-0"
				}
			/>
			<span>{children}</span>
		</p>
	);
}

function Saved({
	result,
	score,
}: {
	result: Extract<SaveStatus, { kind: "saved" }>["result"];
	/** The score the page counted. */
	score: number;
}) {
	const place = placeText(result);
	const paid = result.play ? playRewardText(result.play) : null;
	return (
		<>
			{result.newBest ? (
				<Line icon={TrophyIcon}>New best{place ? `: ${place}` : ""}.</Line>
			) : null}
			<Line icon={CheckIcon}>
				{result.score === score
					? "Saved."
					: `Saved. The server's replay counts ${formatNumberFull(result.score)}.`}
				{place && !result.newBest ? ` You are ${place}.` : ""}
				{paid ? <CurrencyText>{` ${paid}`}</CurrencyText> : null}
			</Line>
		</>
	);
}

function SaveLine({ score, status }: { score: number; status: SaveStatus }) {
	switch (status.kind) {
		case "saved":
			return <Saved result={status.result} score={score} />;
		case "saving":
			return (
				<Line icon={LoaderIcon} spin>
					Saving this run.
				</Line>
			);
		case "signed-out":
			return (
				<div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
					<SteamSignInButton callbackURL={SLEIGH_PATH} />
					to save your runs and get on the leaderboard.
				</div>
			);
		case "stored":
			return (
				<Line icon={CheckIcon}>Saved. The leaderboard shows your best.</Line>
			);
		default:
			return (
				<Line icon={CloudOffIcon}>
					{status.kept
						? `This run is not saved yet. ${status.why} It is sent again when you are back online or open this page again soon.`
						: `This run was not saved. ${status.why}`}
				</Line>
			);
	}
}

function Stat({ label, value }: { label: string; value: string }) {
	return (
		<div className="rounded-xl bg-white/10 px-2 py-1.5 text-center">
			<dt className="text-[11px] text-white/75">{label}</dt>
			<dd className="font-display font-extrabold text-lg tabular-nums leading-tight">
				{value}
			</dd>
		</div>
	);
}

export function SleighResult({
	result,
	status,
}: {
	result: FinishedSleigh;
	status: SaveStatus | null;
}) {
	return (
		<div className="space-y-3">
			<div>
				<h2 className="font-bold text-sm text-white/80">
					{result.finished ? "You made it to the tree" : "The sleigh went down"}
				</h2>
				<p className="font-display font-extrabold text-5xl tabular-nums leading-none">
					{formatNumberFull(result.score)}
				</p>
			</div>
			<dl className="grid grid-cols-4 gap-1.5">
				<Stat label="Delivered" value={formatNumberFull(result.delivered)} />
				<Stat label="Perfect" value={formatNumberFull(result.perfect)} />
				<Stat label="Combo" value={`x${result.mostCombo}`} />
				<Stat label="At the tree" value={formatNumberFull(result.presents)} />
			</dl>
			{status ? <SaveLine score={result.score} status={status} /> : null}
		</div>
	);
}
