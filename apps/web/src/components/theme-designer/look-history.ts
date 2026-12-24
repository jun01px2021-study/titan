// Undo and redo in the theme designer (#1835): the looks a design had since it
// was opened. No React.
import type { ThemeLook } from "@hype/contracts/theme-look";

/** Changes closer together than this are one step, such as a slider's. */
const ONE_STEP_MS = 400;
const STEPS_MAX = 100;

export type HistoryWay = "redo" | "undo";

export class LookHistory {
	/** When the last change came; the next one after a pause is a new step. */
	private last = Number.NEGATIVE_INFINITY;
	private readonly looks: Record<HistoryWay, ThemeLook[]> = {
		redo: [],
		undo: [],
	};

	/** `before` is the look that a change made at `at` replaced. */
	changed(before: ThemeLook, at: number): void {
		if (at - this.last > ONE_STEP_MS) {
			this.looks.undo.push(before);
			if (this.looks.undo.length > STEPS_MAX) {
				this.looks.undo.shift();
			}
		}
		this.last = at;
		this.looks.redo = [];
	}

	/** The next change is a step of its own, however soon it comes. */
	endStep(): void {
		this.last = Number.NEGATIVE_INFINITY;
	}

	/** The look one step back or on from `now`, or null when there is none. */
	go(way: HistoryWay, now: ThemeLook): ThemeLook | null {
		const look = this.looks[way].pop();
		if (!look) {
			return null;
		}
		this.looks[way === "undo" ? "redo" : "undo"].push(now);
		this.endStep();
		return look;
	}

	/** Which ways there is a step to go. */
	get ways(): Record<HistoryWay, boolean> {
		return {
			redo: this.looks.redo.length > 0,
			undo: this.looks.undo.length > 0,
		};
	}
}
