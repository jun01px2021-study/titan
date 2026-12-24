"use client";

/**
 * The tag over a landmark on your own map: its name, its stage pips, and the
 * coins its next stage or its repair costs. Pressing it builds or repairs.
 * Display only: the cost comes from the server's state.
 */
import type { FortuneLandmarkState } from "@hype/contracts/fortune";

import { fortuneSymbolSrc } from "./fortune-art";
import {
	type FortuneBoardMark,
	FortunePic,
	FortunePips,
} from "./fortune-board";
import { FfNum } from "./fortune-number";

type PinKind = "build" | "done" | "repair";

const pinKind = (mark: FortuneLandmarkState): PinKind => {
	if (mark.repairCostCoins !== null) {
		return "repair";
	}
	return mark.nextCostCoins === null ? "done" : "build";
};

/** What a build leads to, for the ear: the pips show it to the eye. */
const stageWords = (kind: PinKind, state: FortuneLandmarkState) =>
	kind === "repair" ? "" : ` to stage ${state.stage + 1} of ${state.maxStage}`;

function DonePin({ mark, name }: { mark: FortuneBoardMark; name: string }) {
	return (
		<div className="ff-pin">
			<span className="ff-tag">
				<span className="ff-tag-name font-display font-extrabold uppercase">
					{name}
				</span>
				<FortunePips mark={mark} />
				<span
					className="ff-cost font-display font-extrabold uppercase"
					data-kind="done"
				>
					Built
				</span>
			</span>
		</div>
	);
}

export function FortuneHomePin({
	coins,
	disabled,
	mark,
	name,
	onWork,
	state,
	working,
}: {
	/** Coins the player holds now. */
	coins: number;
	disabled: boolean;
	mark: FortuneBoardMark;
	name: string;
	onWork: (state: FortuneLandmarkState) => void;
	state: FortuneLandmarkState;
	/** This landmark's build or repair is on its way to the server. */
	working: boolean;
}) {
	const kind = pinKind(state);
	if (kind === "done") {
		return <DonePin mark={mark} name={name} />;
	}
	const cost =
		(kind === "repair" ? state.repairCostCoins : state.nextCostCoins) ?? 0;
	const short = cost > coins;
	return (
		<div className="ff-pin" data-busy={working ? "" : undefined}>
			<button
				className="ff-tag"
				disabled={disabled || short}
				onClick={() => onWork(state)}
				type="button"
			>
				<span className="ff-tag-name font-display font-extrabold uppercase">
					{name}
				</span>{" "}
				<FortunePips mark={mark} />
				<span
					className="ff-cost font-display font-extrabold tabular-nums"
					data-kind={kind}
					data-short={short ? "" : undefined}
				>
					<FortunePic height={256} src={fortuneSymbolSrc("coin")} width={256} />
					<FfNum value={cost} />
					<span className="ff-cost-word uppercase">
						{" "}
						{kind === "repair" ? "Repair" : "Build"}
					</span>
				</span>
				<span className="sr-only">
					{stageWords(kind, state)}
					{short ? ". Not enough coins." : ""}
				</span>
			</button>
		</div>
	);
}
