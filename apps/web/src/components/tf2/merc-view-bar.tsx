"use client";

// The controls under the 3D merc: his taunt, a close-up, and the light he
// stands in.

import { PlayIcon, SquareIcon, ZoomInIcon } from "lucide-react";
import type { ReactNode } from "react";

import { MERC_LIGHTS, type MercView } from "./use-merc-view";

/** What TF2 puts before the name of a taunt: "Taunt: Conga". */
const PREFIX = /^Taunt: /;

/** The taunt of the loadout, which he can play. */
export interface PosterTaunt {
	/** As TF2 names the item. */
	name: string;
	onPlaying: (playing: boolean) => void;
	playing: boolean;
}

/** Looks like the team buttons beside it (team-toggle.tsx). */
function ViewButton({
	children,
	onClick,
	pressed,
}: {
	children: ReactNode;
	onClick: () => void;
	pressed?: boolean;
}) {
	return (
		<button
			aria-pressed={pressed}
			className="inline-flex h-7 min-w-0 items-center gap-1.5 rounded-md px-2 font-medium text-muted-foreground text-xs hover:bg-muted aria-pressed:bg-muted aria-pressed:text-foreground"
			onClick={onClick}
			type="button"
		>
			{children}
		</button>
	);
}

export function MercViewBar({
	taunt,
	view: { closeUp, light, setCloseUp, setLight },
}: {
	taunt?: PosterTaunt;
	view: MercView;
}) {
	return (
		<div className="flex flex-wrap items-center justify-center gap-1">
			{taunt ? (
				<ViewButton onClick={() => taunt.onPlaying(!taunt.playing)}>
					{taunt.playing ? (
						<SquareIcon aria-hidden className="size-3.5 shrink-0" />
					) : (
						<PlayIcon aria-hidden className="size-3.5 shrink-0" />
					)}
					<span className="truncate">
						{taunt.playing ? "Stop" : "Play"} {taunt.name.replace(PREFIX, "")}
					</span>
				</ViewButton>
			) : null}
			<ViewButton onClick={() => setCloseUp(!closeUp)} pressed={closeUp}>
				<ZoomInIcon aria-hidden className="size-3.5 shrink-0" />
				Close-up
			</ViewButton>
			{/* biome-ignore lint/a11y/useSemanticElements: toggle buttons, not a form field */}
			<div
				aria-label="Light on the merc"
				className="flex flex-wrap justify-center gap-1"
				role="group"
			>
				{MERC_LIGHTS.map(({ id, name }) => (
					<ViewButton
						key={id}
						onClick={() => setLight(id)}
						pressed={light === id}
					>
						{name}
					</ViewButton>
				))}
			</div>
		</div>
	);
}
