const OWN_CLICK =
	"button,input,select,textarea,label,summary,[role=button],[contenteditable]";

/**
 * Where a click takes this tab when it is a plain one on a link of this site;
 * null for a new tab, a download, another site, or a button inside the link.
 */
export function clickedAddress(event: MouseEvent): URL | null {
	if (
		event.defaultPrevented ||
		event.button !== 0 ||
		event.altKey ||
		event.ctrlKey ||
		event.metaKey ||
		event.shiftKey ||
		!(event.target instanceof Element)
	) {
		return null;
	}
	const link = event.target.closest("a");
	if (
		!link?.href ||
		link.hasAttribute("download") ||
		(link.target !== "" && link.target !== "_self")
	) {
		return null;
	}
	const inner = event.target.closest(OWN_CLICK);
	if (inner && inner !== link && link.contains(inner)) {
		return null;
	}
	const url = new URL(link.href);
	return url.origin === window.location.origin ? url : null;
}
