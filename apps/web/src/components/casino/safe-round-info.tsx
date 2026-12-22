import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import { BombIcon } from "lucide-react";
import Link from "next/link";
import { Credits } from "@/components/core/num";
import { LiveTimeAgo } from "./countdown";
import { countLabel, formatDuration, ordinal } from "./format";
import type { SafeView } from "./types";
import { UserChip } from "./user-chip";

/** Which safe this is, and how the one before it ended. */
export function SafeFacts({ view }: { view: SafeView }) {
	const { previous, safe } = view;
	return (
		<div className="space-y-1 text-muted-foreground text-sm">
			<p>
				{ordinal(safe.number)} safe, started{" "}
				<LiveTimeAgo date={safe.startedAt} />,{" "}
				{countLabel(safe.attemptCount, "try", "tries")} so far.
			</p>
			{previous?.status === "unlocked" ? (
				<p>
					The last safe was opened by{" "}
					<UserChip className="align-middle" user={previous.winner} /> in{" "}
					{formatDuration(previous.durationSec ?? 0)} and held{" "}
					<span className="text-success">
						<Credits cents={previous.pot} />
					</span>
					.
				</p>
			) : null}
			{previous && previous.status !== "unlocked" ? (
				<p>
					<BombIcon aria-hidden="true" className="inline size-4" /> The last
					safe exploded after {formatDuration(previous.durationSec ?? 0)}.
				</p>
			) : null}
		</div>
	);
}

/** The rules in words, then the proof that this round is fair. */
export function RoundInfo({ view }: { view: SafeView }) {
	const { rules, safe } = view;
	return (
		<>
			<Card>
				<CardHeader>
					<CardTitle>How it works</CardTitle>
				</CardHeader>
				<CardContent className="space-y-3 text-muted-foreground text-sm">
					<p>
						Everybody works on the same safe. Guess its 4-digit code; each try
						costs {countLabel(rules.attemptCost, "lucky coin", "lucky coins")}.
						The safe only says right or wrong, never which digits match.
					</p>
					<p>
						A new safe holds <Credits cents={rules.basePot} /> and grows every
						hour. Every wrong code adds <Credits cents={rules.failIncrement} />.
					</p>
					<p>
						The right code wins the whole prize. If nobody finds it, the safe
						explodes at <Credits cents={rules.explodeAt} /> and a new one takes
						its place.
					</p>
				</CardContent>
			</Card>
			<Card>
				<CardHeader>
					<CardTitle>Round integrity</CardTitle>
					<CardDescription>
						Made when the round started, so you can check the code was never
						changed.
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-2 text-xs">
					<p>
						<span className="text-muted-foreground">Public seed </span>
						<span className="break-all">{safe.publicSeed}</span>
					</p>
					<p className="break-all">
						<span className="text-muted-foreground">Hash </span>
						<Link
							className="underline-offset-2 hover:underline"
							href={`/arcade/breakthesafe/fair?hash=${safe.hash}`}
						>
							{safe.hash}
						</Link>
					</p>
				</CardContent>
			</Card>
		</>
	);
}
