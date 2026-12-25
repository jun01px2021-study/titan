// Whether a person is at the page (#2095). Crawlers that run the site's pages
// open one, wait and leave; a person moves the pointer, touches, scrolls or
// presses a key. Views wait for the first of these, and are never sent when
// none comes. Moving around the site keeps the page, so it is asked only once.

const SIGNS = [
	"pointerdown",
	"pointermove",
	"touchstart",
	"wheel",
	"keydown",
] as const;

type Page = Pick<EventTarget, "addEventListener" | "removeEventListener">;

/**
 * Runs what it is given at the first input on `page`, or at once after it.
 * `earlier`: whether there was input before this started to listen.
 */
export function firstInput(page: Page, earlier: () => boolean) {
	let seen = false;
	const waiting: (() => void)[] = [];
	const onInput = (event: Event) => {
		// Events that a script makes are no person.
		if (!event.isTrusted) {
			return;
		}
		seen = true;
		for (const sign of SIGNS) {
			page.removeEventListener(sign, onInput, true);
		}
		for (const run of waiting.splice(0)) {
			run();
		}
	};
	for (const sign of SIGNS) {
		page.addEventListener(sign, onInput, { capture: true, passive: true });
	}
	return (run: () => void): void => {
		if (seen || earlier()) {
			run();
		} else {
			waiting.push(run);
		}
	};
}
