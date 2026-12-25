/** Lets one press through until its work is done. */
export interface PressLock {
	/** The work of the press ended, well or not. */
	done: () => void;
	press: (run: () => void) => void;
}

/**
 * One press at a time. A button turns busy only with the next render, so the
 * second click of a double click came through: with "All 12" typed in, it
 * asked for one more (#1997). Keep one lock per button, in a state.
 */
export function pressLock(): PressLock {
	let held = false;
	return {
		done: () => {
			held = false;
		},
		press: (run) => {
			if (held) {
				return;
			}
			held = true;
			run();
		},
	};
}
