"use client";

import {
	type ReactNode,
	useLayoutEffect,
	useState,
	useSyncExternalStore,
} from "react";

const never = () => () => undefined;

/**
 * Round every picture with a `srcSet`, widths (`1280w`) or `2x`. Chrome keeps
 * such an <img> for the life of the tab from the moment it is made until it leaves
 * the page, and React often makes a page it then throws away and never puts
 * in: the picture held that whole page for ever (#1819). So inside the site
 * it is made only once the part round it is on the page, before the first
 * paint. The server's HTML has it as always.
 *
 * For many small pictures give one `src` and no `srcSet` instead
 * (artSources in lib/art-src.ts). settled.test.ts finds a picture without it.
 */
export function Settled({ children }: { children: ReactNode }) {
	const server = useSyncExternalStore(
		never,
		() => false,
		() => true
	);
	const [settled, setSettled] = useState(server);
	useLayoutEffect(() => setSettled(true), []);
	return settled ? children : null;
}
