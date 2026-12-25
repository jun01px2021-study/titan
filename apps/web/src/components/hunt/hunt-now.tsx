"use client";

import type { HuntAnswer, HuntClueKind, HuntView } from "@hype/contracts/hunt";
import { buttonVariants } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import {
	ClockIcon,
	Gamepad2Icon,
	type LucideIcon,
	MapIcon,
	MapPinIcon,
} from "lucide-react";
import Link from "next/link";

import { useHydrated } from "@/hooks/use-hydrated";
import { useNow } from "@/hooks/use-now";
import { formatUtcDateTime, formatViewerDateTime } from "@/lib/utc";

import { NextPrize } from "./hunt-prize";
import { countdown, nowTitle } from "./hunt-words";

const CLUE_ICONS: Record<HuntClueKind, LucideIcon> = {
	area: MapPinIcon,
	map: MapIcon,
	mode: Gamepad2Icon,
};

const TITLE =
	"text-balance font-display font-extrabold text-2xl uppercase leading-none sm:text-3xl";

/** A big clock to `at`; `soon` once that time has come. */
function Clock({
	at,
	label,
	soon,
}: {
	at: string | null;
	label: string;
	soon: string;
}) {
	const left = countdown(at, useNow());
	return left ? (
		<p>
			<span className="block text-sm text-white/85">{label}</span>
			<span
				className="font-display font-extrabold text-5xl tabular-nums leading-tight"
				role="timer"
				suppressHydrationWarning
			>
				{left}
			</span>
		</p>
	) : (
		<p className="text-white/90" suppressHydrationWarning>
			{soon}
		</p>
	);
}

/** The time until the next clue, in the row where that clue will be. */
function NextClue({ at }: { at: string }) {
	const left = countdown(at, useNow());
	return (
		<li className="flex items-center gap-3 rounded-xl bg-black/20 px-3 py-2.5 text-white/85">
			<ClockIcon aria-hidden="true" className="size-5 shrink-0" />
			<span className="tabular-nums" suppressHydrationWarning>
				{left ? `Next clue in ${left}` : "The next clue is coming"}
			</span>
		</li>
	);
}

function Clues({ hunt }: { hunt: HuntView }) {
	const { clues, nextClueAt } = hunt.now;
	return (
		<ol aria-label="Clues" className="space-y-2">
			{clues.map(({ kind, text }) => {
				const Icon = CLUE_ICONS[kind];
				return (
					<li
						className="flex items-center gap-3 rounded-xl bg-white/15 px-3 py-2.5 font-semibold"
						key={kind}
					>
						<Icon aria-hidden="true" className="size-5 shrink-0" />
						<span className="min-w-0 break-words">{text}</span>
					</li>
				);
			})}
			{nextClueAt ? <NextClue at={nextClueAt} /> : null}
		</ol>
	);
}

/** The end of the running hunt, under its name: in UTC until the browser knows the viewer's zone. */
export function HuntEnds({ at }: { at: string }) {
	const hydrated = useHydrated();
	const left = countdown(at, useNow());
	return (
		<p className="text-muted-foreground text-sm" suppressHydrationWarning>
			Ends{" "}
			<time dateTime={at}>
				{hydrated ? formatViewerDateTime(at) : formatUtcDateTime(at)}
			</time>
			{left ? `, in ${left}` : null}
		</p>
	);
}

/** Between two hunts: when the next one starts, and what for. */
export function NextHunt({
	next: { at, prize },
}: {
	next: NonNullable<HuntAnswer["next"]>;
}) {
	return (
		<section
			aria-labelledby="hunt-next"
			className="hunt-panel space-y-5 p-5 sm:p-6"
		>
			<h2 className={TITLE} id="hunt-next">
				The next hunt
			</h2>
			<Clock at={at} label="It starts in" soon="It starts in a moment." />
			{prize ? <NextPrize prize={prize} /> : null}
		</section>
	);
}

/** What goes on now: the time to the next card, or the clues to the one that is out. */
export function HuntNowPanel({ hunt }: { hunt: HuntView }) {
	const { nextAt, phase } = hunt.now;
	const race = phase === "race";
	return (
		<section
			aria-labelledby="hunt-now"
			className="hunt-panel space-y-5 p-5 sm:p-6"
			data-tone={race ? "red" : undefined}
		>
			<h2 className={TITLE} id="hunt-now">
				<span role="status">{nowTitle(hunt)}</span>
			</h2>
			{phase === "waiting" ? (
				<Clock
					at={nextAt}
					label="It is hidden in"
					soon="It shows up on one of our servers soon."
				/>
			) : null}
			{phase === "hidden" ? <Clues hunt={hunt} /> : null}
			{race ? (
				<p className="text-pretty text-white/90">
					Now it is about who holds them. Trade, buy or ask for the cards you
					miss. The first player with all nine wins.
				</p>
			) : (
				<Link
					className={cn(
						buttonVariants({ size: "lg", variant: "secondary" }),
						"h-11 w-full bg-white px-5 text-[#1d3b51] hover:bg-white/90 sm:w-auto"
					)}
					href="/servers"
				>
					Find a server
				</Link>
			)}
		</section>
	);
}
