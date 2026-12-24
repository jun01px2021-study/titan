import type { SiteThemeId } from "@hype/contracts/site-themes";

import type { OwnSiteStyle } from "@/lib/accent";
import { dressOwnSite, ownSiteOn } from "@/lib/dress-own-site";

// The site's styles inside the preview's own document (#1783). The preview is
// a window of its own, so that the phone layout, the dark colors and the fixed
// scene behave as they do on a real profile.

const STYLES = 'link[rel="stylesheet"], style';
/** Set by the preview itself, not taken over from the page. */
const OWN_ATTRIBUTES = new Set(["style"]);

const loaded = (link: Element) =>
	new Promise<void>((resolve) => {
		link.addEventListener("load", () => resolve(), { once: true });
		link.addEventListener("error", () => resolve(), { once: true });
	});

/**
 * Copies the page's stylesheets that `target` does not have yet, in the same
 * order. Resolves when they can be used.
 */
function copyStyles(
	target: Document,
	copies: Map<Element, Element>
): Promise<unknown> {
	const waits: Promise<void>[] = [];
	let last: Element | undefined;
	for (const style of document.querySelectorAll(STYLES)) {
		let copy = copies.get(style);
		if (!copy) {
			copy = target.importNode(style, true);
			copies.set(style, copy);
			if (style.tagName === "LINK") {
				waits.push(loaded(copy));
			}
			if (last) {
				last.after(copy);
			} else {
				target.head.prepend(copy);
			}
		}
		last = copy;
	}
	return Promise.all(waits);
}

/** Gives `to` the classes, fonts and switches of `from`. */
function copyAttributes(from: Element, to: Element) {
	for (const name of to.getAttributeNames()) {
		if (!(from.hasAttribute(name) || OWN_ATTRIBUTES.has(name))) {
			to.removeAttribute(name);
		}
	}
	for (const name of from.getAttributeNames()) {
		if (!OWN_ATTRIBUTES.has(name)) {
			to.setAttribute(name, from.getAttribute(name) ?? "");
		}
	}
}

/** The light or the dark colors, whatever the page around it has. */
export function setDark(target: Document, dark: boolean) {
	const root = target.documentElement;
	root.classList.toggle("dark", dark);
	root.classList.toggle("light", !dark);
	root.style.colorScheme = dark ? "dark" : "light";
	root.style.scrollbarWidth = "none";
}

/** A theme for a preview: a site theme, or the colors of an own design (#1947). */
export type PreviewSiteTheme = OwnSiteStyle | SiteThemeId;

/**
 * The website's theme (#1891): the one of `theme`, or the normal look for null.
 * Undefined leaves the one the page around it wears.
 */
export function setSiteTheme(
	target: Document,
	theme: PreviewSiteTheme | null | undefined
) {
	if (theme === undefined) {
		return;
	}
	const root = target.documentElement;
	// The staff console has no theme; its preview still shows one.
	root.removeAttribute("data-staff-console");
	if (theme !== null && typeof theme === "object") {
		dressOwnSite(root, theme);
		root.setAttribute("data-site-theme", "own");
	} else if (theme) {
		root.setAttribute("data-site-theme", theme);
	} else {
		root.removeAttribute("data-site-theme");
	}
}

/**
 * Keeps `target` dressed like the page. `onRoot` runs after the page's own
 * switches were copied, `onReady` once the first styles are in. `dress` copies
 * them again, for a preview that no longer has a theme of its own.
 */
export function followPage(
	target: Document,
	{ onReady, onRoot }: { onReady: () => void; onRoot: () => void }
): { dress: () => void; stop: () => void } {
	const copies = new Map<Element, Element>();
	const root = () => {
		copyAttributes(document.documentElement, target.documentElement);
		copyAttributes(document.body, target.body);
		// The page's own design (#1947) has its colors in the style.
		dressOwnSite(target.documentElement, ownSiteOn(document.documentElement));
		onRoot();
	};
	root();
	copyStyles(target, copies).then(onReady);
	const styles = new MutationObserver(() => copyStyles(target, copies));
	styles.observe(document.head, { childList: true });
	const attributes = new MutationObserver(root);
	attributes.observe(document.documentElement, { attributes: true });
	return {
		dress: root,
		stop: () => {
			styles.disconnect();
			attributes.disconnect();
		},
	};
}
