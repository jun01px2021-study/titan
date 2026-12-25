"use client";

import { useEffect } from "react";
import { preload } from "react-dom";

/** The sheets this page has. They stay, taking one away restyles the page. */
const added = new Set<string>();

/** Puts a sheet in the head once, however often it is asked for. */
export function addSheet(
	href: string,
	have: Set<string> = added,
	page: Pick<Document, "createElement" | "head"> = document
): void {
	if (have.has(href)) {
		return;
	}
	have.add(href);
	const link = page.createElement("link");
	link.rel = "stylesheet";
	link.href = href;
	page.head.append(link);
}

/**
 * The stylesheet of one theme font (#1835).
 *
 * Not a `<link precedence>`: React holds back what it draws until such a sheet
 * is there. One new font in a list hid the whole page for half a second while
 * scrolling, and laid it out twice (#1459). The letters swap when the font is
 * there (`font-display: swap`), so nothing has to wait for it.
 */
export function FontSheet({ href }: { href: string }) {
	preload(href, { as: "style" });
	useEffect(() => {
		addSheet(href);
	}, [href]);
	return null;
}
