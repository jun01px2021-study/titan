"use client";

import {
	type ReactNode,
	useLayoutEffect,
	useState,
	useSyncExternalStore,
} from "react";

const never = () => () => undefined;

/**
 * Round a picture whose `srcSet` has widths (`1280w`). Chrome keeps such an
 * <img> for the life of the tab from the moment it is made until it leaves
 * the page, and React often makes a page it then throws away and never puts
 * in: the picture held that whole page for ever (#1819). So inside the site
 * it is made only once the part round it is on the page, before the first
 * paint. The server's HTML has it as always.
 *
 * Not needed for `1x`/`2x` (lib/art-src.ts), so many small pictures use that.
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
