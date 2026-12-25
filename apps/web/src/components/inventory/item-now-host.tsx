"use client";

import dynamic from "next/dynamic";

import { useWishes } from "./item-now";

/* The chest reel, the card reveal and the item window load with the first use. */
const ItemNowLayer = dynamic(
	() => import("./item-now-layer").then((m) => m.ItemNowLayer),
	{ ssr: false }
);

/** Mounted once per page, beside the item popover (item-preview-host.tsx). */
export function ItemNowHost() {
	const { used, wish } = useWishes();
	return used ? <ItemNowLayer wish={wish} /> : null;
}
