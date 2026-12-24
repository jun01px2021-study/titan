"use client";

import { hasRole } from "@hype/auth/role-rank";
import type { RhythmPlayed, RhythmReview } from "@hype/contracts/rhythm";
import { Button } from "@hype/ui/components/button";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { ToggleGroup, ToggleGroupItem } from "@hype/ui/components/toggle-group";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type ReactNode, useState } from "react";

import { CurrencyAmount } from "@/components/core/currency-amount";
import { RelativeTime } from "@/components/site/relative-time";
import { useMe } from "@/hooks/use-me";
import { roleOf } from "@/lib/staff-role";
import { CursorList, useCursorList } from "../cursor-list";
import { SAMPLE_DATE, sampleUser } from "../samples";
import { HISTORY_ROW } from "../tables/history";
import { UserChip } from "../user-chip";
import { RhythmHits } from "./rhythm-hits";
import { RHYTHM_KEY } from "./use-rhythm";
import { noteText, roundText } from "./words";

const LIMIT = 25;
const ITEM =
	"h-9 bg-tint hover:bg-tint-strong aria-pressed:bg-brand aria-pressed:text-brand-foreground";

/** Layout only (never shown): rounds while the list loads. */
const SAMPLE_ROUNDS: RhythmPlayed[] = Array.from({ length: 8 }, (_, n) => ({
	bpm: 120,
	capped: false,
	coins: 10,
	endedAt: SAMPLE_DATE,
	extra: 3,
	good: 20,
	id: `sample-round-${n}`,
	missed: 7,
	outcome: "played",
	payout: 10,
	perfect: 80,
	score: 840,
	tooExact: false,
}));

const SAMPLE_REVIEWS: RhythmReview[] = SAMPLE_ROUNDS.map((round, n) => ({
	player: sampleUser(n),
	round,
	spread: 18,
}));

function Payout({ round }: { round: RhythmPlayed }) {
	if (round.payout === 0) {
		return <span>No coins</span>;
	}
	return (
		<span
			className={round.payout > round.coins ? "font-medium text-success" : ""}
		>
			Paid <CurrencyAmount amount={round.payout} currency="luckycoins" />
		</span>
	);
}

function RoundRow({
	children,
	round,
	staff,
}: {
	/** Who played it, for staff. */
	children?: ReactNode;
	round: RhythmPlayed;
	staff: boolean;
}) {
	const [open, setOpen] = useState(false);
	const note = noteText(round);
	return (
		<li className={HISTORY_ROW}>
			{children}
			<span className="min-w-0 flex-1 basis-56">{roundText(round)}</span>
			{note ? <span className="font-medium">{note}</span> : null}
			<span className="text-muted-foreground">
				Stake <CurrencyAmount amount={round.coins} currency="luckycoins" />
			</span>
			<Payout round={round} />
			<span className="text-muted-foreground text-xs">
				<RelativeTime date={round.endedAt} />
			</span>
			{round.outcome === "played" ? (
				<Button
					aria-expanded={open}
					onClick={() => setOpen(!open)}
					size="sm"
					variant="secondary"
				>
					{open ? "Hide hits" : "Show hits"}
				</Button>
			) : null}
			{open ? (
				<div className="w-full pt-2">
					<RhythmHits id={round.id} staff={staff} />
				</div>
			) : null}
		</li>
	);
}

function MyRounds() {
	const list = useCursorList<RhythmPlayed>({
		limit: LIMIT,
		path: "/api/casino/rhythm/history",
		queryKey: [...RHYTHM_KEY, "history"],
	});
	return (
		<CursorList
			emptyDescription="Rounds you play with lucky coins show up here. Practice is not kept."
			emptyTitle="You have not played yet"
			errorTitle="Couldn't load your rounds"
			label="Loading your rounds"
			list={list}
			sample={SAMPLE_ROUNDS}
		>
			{(rounds) => (
				<ul className="space-y-2">
					{rounds.map((round) => (
						<RoundRow key={round.id} round={round} staff={false} />
					))}
				</ul>
			)}
		</CursorList>
	);
}

const CHECK = "?show=check";

/** Staff: the rounds with timing no person can hold, or all of one player. */
function CheckRounds({ player }: { player: string | undefined }) {
	const list = useCursorList<RhythmReview>({
		limit: LIMIT,
		params: { player },
		path: "/api/casino/rhythm/review",
		queryKey: [...RHYTHM_KEY, "review", player ?? null],
	});
	const show = (search: string) =>
		window.history.replaceState(null, "", search);
	return (
		<div className="space-y-3">
			<div className="flex flex-wrap items-center gap-2">
				<p className="min-w-0 flex-1 basis-56 text-muted-foreground text-sm">
					{player
						? "Every round of this player."
						: "Rounds with timing no person can hold. They paid the stake back at most."}
				</p>
				{player ? (
					<Button onClick={() => show(CHECK)} size="sm" variant="secondary">
						All players
					</Button>
				) : null}
			</div>
			<CursorList
				emptyDescription={
					player
						? "This player has not finished a round."
						: "A round is listed here when its timing was too exact."
				}
				emptyTitle="No rounds to check"
				errorTitle="Couldn't load the rounds"
				label="Loading the rounds"
				list={list}
				sample={SAMPLE_REVIEWS}
			>
				{(rows) => (
					<ul className="space-y-2">
						{rows.map(({ player: user, round, spread }) => (
							<RoundRow key={round.id} round={round} staff>
								<UserChip marks={false} user={user} />
								{spread === null ? null : (
									<span className="tabular-nums">{spread} ms spread</span>
								)}
								{player ? null : (
									<Button
										onClick={() => show(`${CHECK}&player=${user.id}`)}
										size="sm"
										variant="ghost"
									>
										All rounds
									</Button>
								)}
							</RoundRow>
						))}
					</ul>
				)}
			</CursorList>
		</div>
	);
}

/** The viewer's rounds; staff can also look at others (`?show=check`). */
export function RhythmHistory() {
	const me = useMe();
	const params = useSearchParams();
	if (!me.data) {
		return (
			<Empty className="rounded-lg bg-tint py-10">
				<EmptyHeader>
					<EmptyTitle>Sign in to see your rounds</EmptyTitle>
					<EmptyDescription>
						Every round you play is kept with all its hits.
					</EmptyDescription>
				</EmptyHeader>
				<EmptyContent>
					<Button nativeButton={false} render={<Link href="/login" />}>
						Sign in
					</Button>
				</EmptyContent>
			</Empty>
		);
	}
	if (!hasRole(roleOf(me.data), "mod")) {
		return <MyRounds />;
	}
	const check = params.get("show") === "check";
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
				spacing={1}
				value={[check ? "check" : "yours"]}
			>
				<ToggleGroupItem className={ITEM} value="yours">
					Your rounds
				</ToggleGroupItem>
				<ToggleGroupItem className={ITEM} value="check">
					Rounds to check
				</ToggleGroupItem>
			</ToggleGroup>
			{check ? (
				<CheckRounds player={params.get("player") ?? undefined} />
			) : (
				<MyRounds />
			)}
		</div>
	);
}
