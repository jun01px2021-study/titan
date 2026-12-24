// The colours of a member's own design (#1947, site-own.ts) on <html>. Titan
// Desktop uses this file too, so it only reaches its neighbours.
import { OWN_SITE_PREFIX, type OwnSiteStyle } from "./accent";

/** The colours of an own design on a page (#1947); none without one. */
export function ownSiteOn({ style }: HTMLElement): OwnSiteStyle {
	const names = Array.from(style).filter((name) =>
		name.startsWith(OWN_SITE_PREFIX)
	);
	return Object.fromEntries(
		names.map((name) => [name, style.getPropertyValue(name)])
	);
}

/** Puts the colours of an own design on a page, in place of another's. */
export function dressOwnSite(root: HTMLElement, style: OwnSiteStyle | null) {
	for (const name of Object.keys(ownSiteOn(root))) {
		if (!(style && name in style)) {
			root.style.removeProperty(name);
		}
	}
	for (const [name, value] of Object.entries(style ?? {})) {
		root.style.setProperty(name, value);
	}
}
