"use client";

/** What just happened at the pond: a hint, the bite, the catch or the miss. */
import type { FishingReelResult } from "@hype/contracts/fishing";
import { FISHING_CATCHES, fishingCatch } from "@hype/contracts/fishing-catches";
import { FISHING_RULES, formatGrams } from "@hype/contracts/fishing-rules";
import { Credits } from "@/components/core/num";
import { CatchArt } from "./fishing-art";
import { MISS_TEXT } from "./fishing-text";
import type { Phase } from "./use-round";

function Landed({ result }: { result: FishingReelResult }) {
	const { best, bookFull, first, item } = result;
	if (!item) {
		return null;
	}
	const { about, name, rarity } = fishingCatch(item.catchId);
	return (
		<div className="op-catch" data-rarity={rarity}>
			<div className="op-catch-art">
				<CatchArt of={item.catchId} />
			</div>
			<div className="op-catch-words">
				<p className="op-rarity">{rarity}</p>
				<p className="op-catch-name font-display font-extrabold uppercase">
					{name}
				</p>
				<p className="op-catch-facts tabular-nums">
					{formatGrams(item.grams)}, sells for <Credits cents={item.cents} />
				</p>
				<p className="op-catch-about">{about}</p>
				{first ? <p className="op-badge">New in your catch book</p> : null}
				{best && !first ? (
					<p className="op-badge">Your heaviest so far</p>
				) : null}
				{bookFull ? (
					<p className="op-badge">Book full: the Old Angler title is yours</p>
				) : null}
			</div>
		</div>
	);
}

/** Title and hint of everything that is not a catch; null while it fights. */
function wordsOf(phase: Phase, full: boolean, landed: number) {
	switch (phase.kind) {
		case "missed":
			return MISS_TEXT[phase.why];
		case "out":
			return {
				hint: "Finish it on the tab or device where you hooked it, or cut it here.",
				title: "Your line is already out",
			};
		case "waiting":
		case "casting":
			return { hint: "Strike when the float goes under.", title: "Wait" };
		case "bite":
			return { hint: "Something took the bait.", title: "Strike now!" };
		case "idle":
			if (full) {
				return {
					hint: `It holds ${FISHING_RULES.basket} catches. Sell some or throw some back.`,
					title: "Your basket is full",
				};
			}
			return landed === 0
				? {
						hint: "Cast your line, and strike when the float goes under.",
						title: "Something moves down there",
					}
				: {
						hint: `You know ${landed} of the ${FISHING_CATCHES.length} things down there.`,
						title: "The water is calm",
					};
		default:
			return null;
	}
}

export function FishingNews({
	full,
	landed,
	phase,
}: {
	full: boolean;
	/** Pages of the catch book that are filled. */
	landed: number;
	phase: Phase;
}) {
	const words = wordsOf(phase, full, landed);
	return (
		<div
			aria-live={phase.kind === "bite" ? "assertive" : "polite"}
			className="op-news"
			data-kind={phase.kind}
			role="status"
		>
			{phase.kind === "landed" ? <Landed result={phase.result} /> : null}
			{words ? (
				<div className="op-words" key={phase.kind}>
					<p className="op-words-title font-display font-extrabold uppercase">
						{words.title}
					</p>
					<p>{words.hint}</p>
				</div>
			) : null}
		</div>
	);
}
