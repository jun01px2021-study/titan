import type { MouseEvent } from "react";

/**
 * For a table row that opens its page wherever you click it: presses the
 * row's own link (`data-row-link`), so a row does what that link does. Other
 * links and buttons in the row keep their own job.
 */
export function pressRowLink(event: MouseEvent<HTMLElement>) {
	if (event.target instanceof Element && event.target.closest("a, button")) {
		return;
	}
	event.currentTarget
		.querySelector<HTMLAnchorElement>("a[data-row-link]")
		?.click();
}
