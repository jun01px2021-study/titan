// What the home page's hunt card (legends-hunt-card.tsx) shows: the legend
// on the stage, the same pick as the boss page and the home boss card
// (legends-stage.ts), drawn as one of the seven, and the seven marks around
// it that tell how the hunt stands. No pick (no hunt, all seven beaten, or a
// legend the seven do not know) gives null: the poster of the seven stays.
import {
	LEGEND_COUNT,
	type Legend,
	type LegendsHunt,
} from "@hype/contracts/legends-hunt";

import { wakesIn } from "./legends-hunt-strip";
import { SEVEN, type SevenLegend } from "./legends-seven-data";
import { type StageState, stageLegend } from "./legends-stage";

export type HuntMark = "asleep" | "awake" | "beaten" | "escaped" | "stage";

export interface HuntCardMark {
	name: string;
	numeral: string;
	state: HuntMark;
}

export interface HuntCardPick {
	beaten: number;
	go: string;
	kicker: string;
	legend: Legend;
	/** The seven by slot; `stage` is the one on the card. */
	marks: HuntCardMark[];
	name: string;
	seven: SevenLegend;
	state: StageState;
}

const sameName = (a: string, b: string) =>
	a.trim().toLowerCase() === b.trim().toLowerCase();

/** The big line for the legend on the stage. */
function headline(legend: Legend, state: StageState, nowMs: number) {
	if (state === "target") {
		return { go: "Join the fight", name: `${legend.name} is the target` };
	}
	return {
		go: "See the hunt",
		name: `${legend.name} wakes ${wakesIn(legend.wakesAt, nowMs)}`,
	};
}

export function huntCardPick(
	hunt: LegendsHunt | null,
	nowMs: number
): HuntCardPick | null {
	if (!hunt || hunt.allBeaten) {
		return null;
	}
	const pick = stageLegend(hunt.legends, new Date(nowMs));
	if (!pick) {
		return null;
	}
	const seven = SEVEN.find((s) => sameName(s.name, pick.legend.name));
	if (!seven) {
		return null;
	}
	const beaten = hunt.legends.filter((l) => l.status === "beaten").length;
	const marks = [...hunt.legends]
		.sort((a, b) => a.slot - b.slot)
		.map(
			(l): HuntCardMark => ({
				name: l.name,
				numeral: l.numeral,
				state: l.slot === pick.legend.slot ? "stage" : l.status,
			})
		);
	return {
		beaten,
		kicker: `Legend hunt · ${beaten} of ${LEGEND_COUNT} beaten`,
		legend: pick.legend,
		marks,
		seven,
		state: pick.state,
		...headline(pick.legend, pick.state, nowMs),
	};
}
