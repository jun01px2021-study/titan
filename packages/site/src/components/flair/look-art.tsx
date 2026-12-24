// A drawn look (#1837): a frame, nameplate, banner, name style or effect whose
// picture is a file of its own (public/looks), so a page only loads the looks
// it shows. The file is a column of panels of one size, the still ones first,
// then one per moving layer. Every layer is an `<i>` showing its panel;
// flair-looks.css moves them.
import {
	type FlairDrawing,
	type LookMove,
	lookMotion,
	lookPicture,
	lookSwarm,
	type SwarmPath,
} from "@hype/contracts/flair-drawing";
import { cn } from "@hype/ui/lib/utils";
import type { CSSProperties, ReactNode } from "react";

import { platform } from "../../lib/platform";

/** How a round of each move runs; the steps are `look-<move>` in the sheet. */
const RUN: Readonly<Record<LookMove, string>> = {
	back: "linear infinite reverse",
	beat: "ease-out infinite",
	blink: "step-end infinite",
	bob: "ease-in-out infinite alternate",
	drift: "linear infinite",
	fall: "linear infinite",
	flash: "ease-out infinite",
	flicker: "linear infinite",
	flip: "ease-in-out infinite",
	fly: "linear infinite reverse",
	glow: "ease-in-out infinite alternate",
	hop: "ease-out infinite",
	pass: "linear infinite",
	peek: "ease-in-out infinite",
	pop: "ease-out infinite",
	pulse: "ease-in-out infinite alternate",
	recoil: "ease-out infinite",
	ring: "ease-out infinite",
	rise: "linear infinite",
	shake: "linear infinite",
	spin: "linear infinite",
	sway: "ease-in-out infinite alternate",
	swing: "ease-in-out infinite alternate",
	tick: "steps(12) infinite",
	twinkle: "ease-in-out infinite alternate",
};

/** How a trip of a small picture runs, when not evenly. */
const SWARM_RUN: Partial<Record<SwarmPath, string>> = {
	burst: "ease-out infinite",
	hover: "ease-in-out infinite alternate",
	peek: "ease-in-out infinite",
	twinkle: "ease-in-out infinite alternate",
};

/** Moves that take the steps of another one, run the other way or in ticks. */
const STEPS: Partial<Record<LookMove, LookMove>> = {
	back: "spin",
	fly: "pass",
	tick: "spin",
};

/** The picture of a look, as the sheet reads it. */
const picture = (id: string, panels: number) => ({
	"--look": `url("${platform().art(lookPicture(id))}")`,
	"--panels": panels,
});

/** Where panel `i` of `panels` is in the picture. */
const panelAt = (i: number, panels: number) => ({
	"--panel": `${panels > 1 ? (i * 100) / (panels - 1) : 0}%`,
});

/** The motion of one layer. */
function moving(layer: string) {
	const { at, move, time, wait } = lookMotion(layer);
	return {
		"--move": `look-${STEPS[move] ?? move} ${time} ${wait} ${RUN[move]}`,
		...(at ? { "--at": at } : {}),
	};
}

/** A drawn look, filling the box `className` gives it. */
export function LookArt({
	className,
	drawing,
	id,
}: {
	className?: string;
	drawing: FlairDrawing;
	id: string;
}) {
	const panels = drawing.layers.length + 1;
	return (
		<span
			aria-hidden
			className={cn(
				"flair-look",
				drawing.layers.length > 0 && "flair-anim",
				className
			)}
			data-flair-art=""
			style={
				{
					...picture(id, panels),
					"--tone": drawing.tone,
				} as CSSProperties
			}
		>
			{["", ...drawing.layers].map((layer, i) => (
				<i
					className="flair-part"
					// biome-ignore lint/suspicious/noArrayIndexKey: a fixed decorative list
					key={i}
					style={
						{
							...panelAt(i, panels),
							...(layer ? moving(layer) : {}),
						} as CSSProperties
					}
				/>
			))}
		</span>
	);
}

/** Moves of a drawing that runs once along the name, not on repeat. */
const RUNS_ALONG = new Set<LookMove>(["fly", "pass"]);

/**
 * A name in a drawn style. The letters are cut out of the first panel by day
 * and the second by night, and slide over it with a "drift" layer. The third
 * panel and the moving ones run round the name, as often as it is long.
 */
export function LookName({
	children,
	drawing,
	id,
}: {
	children: ReactNode;
	drawing: FlairDrawing;
	id: string;
}) {
	const drift = drawing.layers.find((l) => lookMotion(l).move === "drift");
	const round = drawing.layers.filter((l) => l !== drift);
	const panels = round.length + 3;
	return (
		<span
			className={cn(
				"flair-name flair-name--look",
				drawing.layers.length > 0 && "flair-anim"
			)}
			style={
				{
					...picture(id, panels),
					...(drift ? moving(drift) : {}),
				} as CSSProperties
			}
		>
			{children}
			<span aria-hidden className="flair-name-round" data-flair-art="">
				{["", ...round].map((layer, i) => (
					<i
						className={cn(
							"flair-part",
							layer &&
								RUNS_ALONG.has(lookMotion(layer).move) &&
								"flair-part--once"
						)}
						// biome-ignore lint/suspicious/noArrayIndexKey: a fixed decorative list
						key={i}
						style={
							{
								...panelAt(i + 2, panels),
								...(layer ? moving(layer) : { "--move": "none" }),
							} as CSSProperties
						}
					/>
				))}
			</span>
		</span>
	);
}

/** Two decimals: the server and the browser must write the same number. */
const round2 = (n: number): number => Math.round(n * 100) / 100;

/**
 * A drawn profile effect: its small pictures spread evenly over the header,
 * each at its own point of the trip. Nothing is random, so the server and the
 * browser draw the same.
 */
export function LookSwarm({
	className,
	drawing,
	id,
	onScreen,
}: {
	className?: string;
	drawing: FlairDrawing;
	id: string;
	onScreen: boolean;
}) {
	const panels = drawing.layers.length;
	return (
		<span
			aria-hidden
			className={cn("flair-effect flair-fx-look", className)}
			data-flair-art=""
			data-on-screen={onScreen ? "" : undefined}
			style={picture(id, panels) as CSSProperties}
		>
			{drawing.layers.flatMap((layer, k) => {
				const { count, path, seconds, size } = lookSwarm(layer);
				return Array.from({ length: count }, (_, i) => {
					const time = seconds * (0.85 + ((i * 0.37 + k * 0.2) % 0.4));
					// From 0.4: the first of each is in view, also in a paused tile.
					const start = ((0.4 + i * 0.618 + k * 0.29) % 1) * time;
					return (
						<i
							// biome-ignore lint/suspicious/noArrayIndexKey: a fixed decorative list
							key={`${k}-${i}`}
							style={
								{
									...panelAt(k, panels),
									"--move": `swarm-${path} ${round2(time)}s ${round2(-start)}s ${SWARM_RUN[path] ?? "linear infinite"}`,
									"--s": round2(size * (0.8 + ((i * 0.53) % 0.45))),
									"--x": `${round2((8 + i * 61.8 + k * 23) % 96)}%`,
									"--y": round2((12 + i * 38.2 + k * 31) % 82),
								} as CSSProperties
							}
						/>
					);
				});
			})}
		</span>
	);
}
