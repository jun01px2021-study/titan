"use client";

import { type ComponentProps, useState } from "react";

import { ShopView } from "./shop-view";

/**
 * The shop, started by its link. A link from one view of the shop to another
 * ("See all new") starts that view, not the filters of the one before. The
 * view also writes its own address (a search, a chip): when the page is
 * refreshed on that one, as after a refused purchase, it goes on as it is,
 * with the item window open and the amount kept (#1424).
 */
export function ShopStart({
	link,
	...view
}: Omit<ComponentProps<typeof ShopView>, "onAddress"> & {
	/** What the address opens (shop-link.ts). */
	link: string;
}) {
	const [start, setStart] = useState({ link, run: 0 });
	const [written, setWritten] = useState(link);
	if (link !== start.link) {
		setStart({ link, run: link === written ? start.run : start.run + 1 });
	}
	return <ShopView {...view} key={start.run} onAddress={setWritten} />;
}
