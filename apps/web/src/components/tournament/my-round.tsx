"use client";

import { TOURNAMENT_PAGE } from "@hype/contracts/tournaments";
import type { Tournament } from "@hype/contracts/tournaments-schemas";
import { Progress } from "@hype/ui/components/progress";
import type { ReactNode } from "react";

import { ViewerDate } from "@/components/core/viewer-date";
import { SteamSignInButton } from "@/components/site/steam-sign-in-button";
import { useMe } from "@/hooks/use-me";
import { formatNumber, formatNumberFull } from "@/lib/format";

function Panel({ children, title }: { children: ReactNode; title: string }) {
	return (
		<section className="space-y-3 rounded-2xl bg-card p-4">
			<h3 className="font-semibold text-base">{title}</h3>
			{children}
		</section>
	);
}

const Note = ({ children }: { children: ReactNode }) => (
	<p className="max-w-prose text-muted-foreground text-sm">{children}</p>
);

/** For who is not in it: how to enter, while that is still possible. */
function NotIn({ tournament }: { tournament: Tournament }) {
	const { data: me } = useMe();
	const [first] = tournament.rounds;
	if (!first || tournament.status === "ended") {
		return null;
	}
	if (first.state === "counting" || first.state === "done") {
		return me ? (
			<Panel title="You are not in this one">
				<Note>
					Everyone who played during the first round was entered. You can join
					the next tournament.
				</Note>
			</Panel>
		) : null;
	}
	return (
		<Panel title="How to enter">
			<Note>
				Play on any Titan server between{" "}
				<ViewerDate at={first.startsAt} format="time" /> and{" "}
				<ViewerDate at={first.endsAt} format="time" />. You are entered by
				yourself and the task shows in your challenges in game.
			</Note>
			{me ? null : (
				<SteamSignInButton
					callbackURL={TOURNAMENT_PAGE}
					label="Sign in to see your round"
				/>
			)}
		</Panel>
	);
}

/** The viewer's round and place in a tournament (#108). */
export function MyRound({ tournament }: { tournament: Tournament }) {
	const { me, rounds, status } = tournament;
	if (!me) {
		return <NotIn tournament={tournament} />;
	}
	const round = rounds[me.round];
	const name = round?.name ?? "";
	if (me.status === "winner") {
		return (
			<Panel title="You won the tournament">
				<Note>You are the last player left. Well played!</Note>
			</Panel>
		);
	}
	if (me.status === "removed") {
		return (
			<Panel title="You are not in this tournament anymore">
				<Note>
					Your account could not take part when the round was counted.
				</Note>
			</Panel>
		);
	}
	if (me.status === "out") {
		return (
			<Panel
				title={
					me.place
						? `You took place #${formatNumberFull(me.place)}`
						: "You have no place"
				}
			>
				<Note>
					{me.place
						? `You went out in the ${name}. This place is final.`
						: "You made no progress in the first round. You can join the next tournament."}
				</Note>
			</Panel>
		);
	}
	if (!round || status !== "running") {
		return null;
	}
	if (round.state === "upcoming") {
		return (
			<Panel title={`You are in the ${name}`}>
				<Note>
					It opens <ViewerDate at={round.startsAt} format="time" />. Your task:{" "}
					{round.task}
				</Note>
			</Panel>
		);
	}
	const shown = Math.min(me.progress, round.goal);
	return (
		<Panel title={`You are in the ${name}`}>
			<p className="max-w-prose text-sm">{round.task}</p>
			<Progress
				aria-label={`Your progress in the ${name}`}
				value={round.goal > 0 ? (shown / round.goal) * 100 : 0}
			/>
			<Note>
				{formatNumber(shown)} of {formatNumber(round.goal)}.{" "}
				{me.completedAt ? (
					<>
						You finished <ViewerDate at={me.completedAt} format="time" />.{" "}
					</>
				) : null}
				{round.state === "counting" ? (
					"The round is over and is being counted."
				) : (
					<>
						The round ends <ViewerDate at={round.endsAt} format="time" />.
					</>
				)}
			</Note>
		</Panel>
	);
}
