// Low performance mode's "Auto" looks at the device once the page can be used
// (watch-speed.ts), but its own code may come in after the page's: a 3D figure
// that starts at that same moment loads megabytes on a weak device first. What
// is heavy waits here until the device has been looked at.
import { type UsablePage, whenUsable } from "./when-usable";

/** Nobody looked by then (that code did not load): start all the same. */
const LONGEST_LOOK_MS = 6000;

/** One page's wait; a test makes its own on a fake page. */
export function waitForLook(page?: UsablePage) {
	let judged = false;
	const waiting = new Set<() => void>();
	return {
		/** The device was looked at, or nobody will look (a pick of On or Off). */
		deviceJudged: () => {
			judged = true;
			for (const start of [...waiting]) {
				start();
			}
		},
		/**
		 * Runs `start` once the page is usable and low performance mode is on if
		 * this device needs it; the answer calls it off.
		 */
		whenJudged: (start: () => void): (() => void) => {
			const clock = page ?? window;
			let timer: number | undefined;
			const stop = () => {
				waiting.delete(go);
				clock.clearTimeout(timer ?? 0);
			};
			const go = () => {
				stop();
				start();
			};
			const forget = whenUsable(() => {
				if (judged) {
					start();
					return;
				}
				waiting.add(go);
				timer = clock.setTimeout(go, LONGEST_LOOK_MS);
			}, page);
			return () => {
				forget();
				stop();
			};
		},
	};
}

export const { deviceJudged, whenJudged } = waitForLook();
