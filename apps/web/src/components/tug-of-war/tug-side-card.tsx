"use client";

import type { TugTeam } from "@hype/contracts/tug-of-war";
import { TUG_SIDE_NAMES, type TugSide } from "@hype/contracts/tug-of-war-rules";
import { cn } from "@hype/ui/lib/utils";
import { CheckIcon } from "lucide-react";

import { ConfirmButton } from "@/components/core/confirm-button";
import { countLabel, formatNumberFull } from "@/lib/format";

/** The cards keep their colour in the light and the dark theme. */
const LOOK: Record<TugSide, { button: string; card: string; quiet: string }> = {
	black: {
		button: "bg-white text-black hover:bg-white/85",
		card: "bg-neutral-950 text-white",
		quiet: "text-white/75",
	},
	white: {
		button: "bg-black text-white hover:bg-black/80",
		card: "bg-white text-neutral-950",
		quiet: "text-black/70",
	},
};

/** One side: its score, its players, and the button to join it. */
export function TugSideCard({
	busy,
	isMine,
	onPick,
	side,
	team,
}: {
	busy: boolean;
	isMine: boolean;
	/** Null while the viewer cannot pick a side. */
	onPick: (() => void) | null;
	side: TugSide;
	team: TugTeam;
}) {
	const look = LOOK[side];
	const name = TUG_SIDE_NAMES[side];
	return (
		<section
			aria-label={name}
			className={cn(
				"flex min-w-0 flex-col gap-3 rounded-3xl p-4 ring-1 ring-border sm:p-6",
				look.card
			)}
		>
			<h2 className="font-display font-extrabold text-2xl uppercase leading-none sm:text-4xl">
				{name}
			</h2>
			<p>
				<b className="block font-display font-extrabold text-3xl tabular-nums leading-none sm:text-5xl">
					{formatNumberFull(team.score)}
				</b>
				<span className={cn("text-sm", look.quiet)}>XP a player</span>
			</p>
			<p className={cn("text-pretty text-sm tabular-nums", look.quiet)}>
				{countLabel(team.players, "player")}, {formatNumberFull(team.active)}{" "}
				active
			</p>
			{isMine ? (
				<p className="mt-auto flex items-center gap-2 font-semibold">
					<CheckIcon aria-hidden="true" className="size-4 shrink-0" />
					Your side
				</p>
			) : null}
			{onPick ? (
				<ConfirmButton
					busy={busy}
					className={cn("mt-auto h-11 w-full", look.button)}
					confirmLabel={`Join ${name}`}
					description="You cannot change your side until the event is over. Only XP you earn from now on counts."
					onConfirm={onPick}
					size="default"
					title={`Play for ${name}?`}
					variant="default"
				>
					Join {name}
				</ConfirmButton>
			) : null}
		</section>
	);
}
