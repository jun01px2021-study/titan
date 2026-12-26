// Links that leave the launcher. The window opens nothing in a new tab, so a
// press on one (or the middle button on any link) would do nothing: the
// browser gets the address instead.
import { toast } from "sonner";

import { siteHref } from "../site/links";
import { webLink } from "./menu-target";
import { call, errorMessage } from "./tauri";

const MIDDLE_BUTTON = 1;

/**
 * What the browser is asked to open for a pressed link; null when the window
 * handles it. `here` is the window's own origin: its pages are the site's in
 * the browser, and only a new tab leaves for them.
 */
export function browserAddress(
	href: string,
	newTab: boolean,
	here: string
): string | null {
	let url: URL;
	try {
		url = new URL(href);
	} catch {
		return null;
	}
	if (url.protocol !== "https:" && url.protocol !== "http:") {
		return null;
	}
	if (url.origin !== here) {
		return url.href;
	}
	return newTab && url.pathname !== "/"
		? siteHref(`${url.pathname}${url.search}${url.hash}`)
		: null;
}

function follow(event: MouseEvent) {
	const middle = event.button === MIDDLE_BUTTON;
	if (event.defaultPrevented || (event.type === "auxclick" && !middle)) {
		return;
	}
	const target = event.target instanceof Element ? event.target : null;
	const href = webLink(target);
	if (href === null) {
		return;
	}
	const newTab =
		middle || target?.closest("a")?.getAttribute("target") === "_blank";
	const address = browserAddress(href, newTab, window.location.origin);
	if (address === null) {
		return;
	}
	event.preventDefault();
	call("open_link", { url: address }).catch((error: unknown) =>
		toast.error(errorMessage(error))
	);
}

/** Once, before the first page renders. */
export function startOutsideLinks() {
	document.addEventListener("click", follow);
	document.addEventListener("auxclick", follow);
}
