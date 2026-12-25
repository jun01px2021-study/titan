import type { LegendsHunt } from "@hype/contracts/legends-hunt";
import { cn } from "@hype/ui/lib/utils";
import { ArrowRightIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { artSrc } from "@/lib/art-src";

import { UPDATE_NAME, UPDATE_SLUG } from "./legends-data";
import { huntStripWords, huntTargetSlot } from "./legends-hunt-strip";
import { SEVEN } from "./legends-seven-data";
import "./legends.css";
import "./legends-story.css";
import "./legends-strip.css";

type FigureState = "asleep" | "awake" | "beaten" | "home" | "target";

/** The strip draws them up to 170px tall; the pictures are 1000px tall. */
const STRIP_ART = 384;

/**
 * Each of the seven's state in the hunt, matched by name; "home" without one.
 * The fight's target (the boss card's pick) is the one that steps forward.
 */
function figureStates(hunt: LegendsHunt | null, nowMs: number): FigureState[] {
	const target = hunt ? huntTargetSlot(hunt, nowMs) : null;
	return SEVEN.map((legend) => {
		const live = hunt?.legends.find(
			(l) => l.name.trim().toLowerCase() === legend.name.trim().toLowerCase()
		);
		if (!live) {
			return "home";
		}
		if (live.slot === target) {
			return "target";
		}
		if (live.status === "awake" || live.status === "asleep") {
			return live.status;
		}
		return "beaten";
	});
}

/**
 * The poster that points at the major update page, on home, contracts and
 * the landing page: the seven legends standing in a row with one line of
 * words beside or under them (the box's own width decides). While the legend
 * hunt is on (`hunt`, from lib/legends-hunt.ts) the awake one stands in full
 * colour, the sleeping ones in the dark, the beaten ones grey, and the link
 * goes straight to the fight. The fight's target steps forward. `compact`
 * is the narrow column's smaller type.
 */
export function LegendsBanner({
	compact = false,
	hunt = null,
	nowMs = 0,
	className,
}: {
	compact?: boolean;
	/** The open hunt, or null for the plain update poster. */
	hunt?: LegendsHunt | null;
	/** The page's clock for "wakes in" (the server's request time). */
	nowMs?: number;
	className?: string;
}) {
	const words = hunt
		? huntStripWords(hunt, nowMs)
		: { go: "Read the story", kicker: "Major update", name: UPDATE_NAME };
	const states = figureStates(hunt, nowMs);
	return (
		<Link
			className={cn("rotl-strip", compact && "rotl-strip--compact", className)}
			data-legends-strip={hunt ? "hunt" : "update"}
			href={`/${UPDATE_SLUG}${hunt ? "#legends" : ""}` as Route}
		>
			<span className="rotl-strip-body">
				<span aria-hidden="true" className="rotl-strip-art">
					{SEVEN.map((legend, i) => (
						// biome-ignore lint/performance/noImgElement: a cut-out with see-through edges, already sized.
						<img
							alt=""
							data-state={states[i]}
							data-team={legend.team}
							decoding="async"
							height={1000}
							key={legend.id}
							loading="lazy"
							src={artSrc(legend.poster, STRIP_ART) ?? legend.poster}
							width={640}
						/>
					))}
				</span>
				<span className="rotl-strip-text">
					<span className="rotl-strip-kicker">{words.kicker}</span>
					<span className="rotl-strip-name">{words.name}</span>
					<span className="rotl-strip-go">
						{words.go}
						<ArrowRightIcon aria-hidden="true" className="size-4" />
					</span>
				</span>
			</span>
		</Link>
	);
}
