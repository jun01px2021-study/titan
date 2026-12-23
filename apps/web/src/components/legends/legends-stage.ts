// Which legend the boss page, the home boss card and the contracts card put
// on the stage (#871). The community fight aims at the target of the
// rotation's turn (@hype/contracts/legends-rotation): the legends still
// standing share the day equally, I to VII on even UTC days and VII to I on
// odd ones, and a defeated one has no turn (#1614). Before the rotation, the
// awake legend with the lowest slot, then the next to wake.
import {
	frontLegend,
	type LegendFall,
	nextLegend,
	targetLegend,
} from "@hype/contracts/legends-hunt";

/** The fields the pick reads. */
interface StageCandidate extends LegendFall {
	status: "asleep" | "awake" | "beaten" | "escaped";
}

/**
 * - `target`: awake and the one every hit goes to;
 * - `next`: none is awake yet, this one wakes first.
 */
export type StageState = "next" | "target";

export interface StagePick<T> {
	legend: T;
	state: StageState;
}

/** The legend on the stage at `now`, or null once none is left to fight. */
export function stageLegend<T extends StageCandidate>(
	legends: readonly T[],
	now: Date
): StagePick<T> | null {
	const target = targetLegend(legends, now) ?? frontLegend(legends);
	if (target) {
		return { legend: target, state: "target" };
	}
	const next = nextLegend(legends);
	return next ? { legend: next, state: "next" } : null;
}
