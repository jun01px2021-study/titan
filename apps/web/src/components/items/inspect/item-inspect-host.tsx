"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

import { preloadChunk, useOpenedOnce } from "@/components/core/lazy-dialog";
import { useBackCloses } from "@/hooks/use-back-closes";

import type { PreviewItem } from "../preview/preview-data";
import { onItemInspectOpen } from "./inspect-store";

const loadWindow = () => import("./item-inspect-window");
/** Mounted at the first open, so pages carry none of its code. */
const ItemInspectWindow = dynamic(
	() => loadWindow().then((m) => m.ItemInspectWindow),
	{ ssr: false }
);
const preloadWindow = preloadChunk(loadWindow);

/**
 * The one item viewer (#2037). Mounted once, beside the item popover; every
 * Inspect button opens it through inspect-store.ts.
 */
export function ItemInspectHost() {
	const [open, setOpen] = useState(false);
	// Each opening is a new one, also of the same item.
	const [shown, setShown] = useState<{ item: PreviewItem; time: number }>();
	const mounted = useOpenedOnce(open);
	useBackCloses(open, () => setOpen(false), "titanItemInspect");
	useEffect(
		() =>
			onItemInspectOpen((item) => {
				setShown((before) => ({ item, time: (before?.time ?? 0) + 1 }));
				setOpen(true);
			}, preloadWindow),
		[]
	);
	return mounted && shown ? (
		<ItemInspectWindow
			item={shown.item}
			key={shown.time}
			onOpenChange={setOpen}
			open={open}
		/>
	) : null;
}
