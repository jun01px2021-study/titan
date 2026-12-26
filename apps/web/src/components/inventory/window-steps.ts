"use client";

// The windows over the inventory are in its address: `?copies=<row id>` for the
// copies behind a grouped tile and `?inspect=<inventory id>` for one item. So
// Back closes the top window instead of leaving the page, and a reload shows
// the same item (#2129).
//
// The history entry holds the windows opened on the way to it, oldest first.
// That tells a window opened here, which Back closes, from one the page was
// opened with, where Back leaves the page.

export type WindowParam = "copies" | "inspect";

const STEPS = "windowSteps";

function steps(): string[] {
	const kept: unknown = window.history.state?.[STEPS];
	return Array.isArray(kept) ? kept : [];
}

/** What the address itself asks for; the hooks may be a render behind it. */
export const askedWindow = (param: WindowParam): string | null =>
	new URLSearchParams(window.location.search).get(param);

function hrefWith(param: WindowParam, id: string | null): string {
	const { pathname, search } = window.location;
	const query = new URLSearchParams(search);
	if (id === null) {
		query.delete(param);
	} else {
		query.set(param, id);
	}
	const text = query.toString();
	return `${pathname}${text ? `?${text}` : ""}`;
}

/** Going back is not instant: a second Escape must not go back twice. */
let leaving = false;

const arrived = () => {
	leaving = false;
};

/** Shows the window of `id`, as one step of the history. */
export function openWindow(param: WindowParam, id: string) {
	arrived();
	const now = steps();
	const href = hrefWith(param, id);
	// It shows another item, or its step is left over from `closeWindow`.
	if (askedWindow(param) !== null || now.at(-1) === param) {
		window.history.replaceState({ [STEPS]: now }, "", href);
		return;
	}
	window.history.pushState({ [STEPS]: [...now, param] }, "", href);
}

/**
 * Closes the window in place: its item was sold, used or opened, or a link in
 * it leads on. Never goes back, which would cancel where the link leads.
 */
export function closeWindow(param: WindowParam) {
	if (askedWindow(param) !== null) {
		window.history.replaceState(
			{ [STEPS]: steps() },
			"",
			hrefWith(param, null)
		);
	}
}

/** The player closes the window: the same as Back when it was opened here. */
export function dismissWindow(param: WindowParam) {
	const now = steps();
	const at = now.lastIndexOf(param);
	if (at === -1) {
		closeWindow(param);
		return;
	}
	if (leaving || askedWindow(param) === null) {
		return;
	}
	leaving = true;
	window.addEventListener("popstate", arrived, { once: true });
	window.history.go(at - now.length);
}
