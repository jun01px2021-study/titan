"use client";

import { CHALLENGE_TITLE_MAX } from "@hype/contracts/challenge-now-limits";
import {
	type InterestedTarget,
	interestedKey,
} from "@hype/contracts/interested-limits";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { LogInIcon } from "lucide-react";
import { type ReactNode, useState } from "react";

import { useInGame } from "@/hooks/use-in-game";

import { announceJoin } from "../announce-join";
import { useStartChallenge } from "../challenge-now/use-challenge";
import { useInterestedJoin } from "./use-interested";

const WAIT_LINES = {
	full: "Every server is full. Join comes back here when a place is free.",
	starting: "A server is getting ready. Join shows here in a minute.",
} as const;

interface JoinProps {
	className?: string;
	/** Called when the player goes there. */
	onJoin?: () => void;
	target: InterestedTarget;
}

function Line({
	children,
	className,
}: {
	children: ReactNode;
	className?: string;
}) {
	return (
		<p className={cn("text-sm", className)} role="status">
			{children}
		</p>
	);
}

/**
 * No server runs the mission yet: "Challenge now" (#1894) gets one, and its
 * bar connects the player. Asked once more first: when another player pressed
 * a moment ago, everybody waits for the same server.
 */
function StartButton({
	className,
	mission,
	onJoin,
}: Omit<JoinProps, "target"> & {
	mission: Extract<InterestedTarget, { kind: "mission" }>;
}) {
	const join = useInterestedJoin(interestedKey(mission));
	const start = useStartChallenge();
	const [checking, setChecking] = useState(false);
	const press = async () => {
		setChecking(true);
		const { data } = await join.refetch();
		setChecking(false);
		if (data?.state !== "start") {
			return;
		}
		start.mutate(
			{ target: mission, title: data.title.slice(0, CHALLENGE_TITLE_MAX) },
			{
				onSuccess: async () => {
					await join.refetch();
					onJoin?.();
				},
			}
		);
	};
	return (
		<Button
			busy={checking || start.isPending}
			className={className}
			onClick={press}
			title="Get a server with it and join the others"
		>
			<LogInIcon aria-hidden="true" />
			Join
		</Button>
	);
}

/**
 * The Join button once enough players are interested (#1922): the server where
 * they meet, or a server that changes to the mission. Shows nothing when there
 * is nothing to join, or when the player is on it.
 */
export function InterestedJoin({ className, onJoin, target }: JoinProps) {
	const inGame = useInGame();
	const { data } = useInterestedJoin(interestedKey(target));
	if (!data || data.state === "none") {
		return null;
	}
	if (data.state === "starting" || data.state === "full") {
		return <Line className={className}>{WAIT_LINES[data.state]}</Line>;
	}
	if (data.state === "start") {
		return target.kind === "mission" ? (
			<StartButton className={className} mission={target} onJoin={onJoin} />
		) : null;
	}
	// The game's own browser cannot open a connect link.
	if (inGame) {
		return (
			<Line className={className}>
				Type !servers in chat to go to {data.server}.
			</Line>
		);
	}
	return (
		<Button
			className={className}
			nativeButton={false}
			onClick={() => {
				announceJoin();
				onJoin?.();
			}}
			render={<a aria-label={`Join ${data.server}`} href={data.connectUrl} />}
		>
			<LogInIcon aria-hidden="true" />
			Join
		</Button>
	);
}
