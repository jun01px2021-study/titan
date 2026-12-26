"use client";

// `/inventory/me?show=<inventory id>` marks that item in the grid ("Show in
// inventory", #1778). The address then loses it, so a reload or Back does not
// do it again. `?inspect=`, which opens its window, stays: see window-steps.ts.
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

const ITEM_ID = /^[a-f0-9]{24}$/i;
/** The item window closes first: it puts the page back where it was. */
const SCROLL_AFTER_MS = 300;

/** The item `?show=` asks for, until something else is chosen. */
export function useShownItem(onShow: () => void) {
	const [id, setId] = useState("");
	const asked = useSearchParams().get("show");
	useEffect(() => {
		const url = new URL(window.location.href);
		// Read from the address itself: gone there means it is marked already.
		if (!asked || url.searchParams.get("show") !== asked) {
			return;
		}
		url.searchParams.delete("show");
		window.history.replaceState(null, "", `${url.pathname}${url.search}`);
		if (ITEM_ID.test(asked)) {
			onShow();
			setId(asked);
		}
	}, [asked, onShow]);
	return { clear: () => setId(""), id };
}

interface Pages {
	fetchNextPage: () => unknown;
	hasNextPage: boolean;
	isFetchingNextPage: boolean;
}

/** Brings the marked tile into view, reading on until it is in the list. */
export function useScrollToShown(
	id: string,
	items: readonly { id: string }[],
	{ fetchNextPage, hasNextPage, isFetchingNextPage }: Pages
) {
	const listed = Boolean(id) && items.some((item) => item.id === id);
	const readOn = Boolean(id) && !listed && hasNextPage && !isFetchingNextPage;
	useEffect(() => {
		if (readOn) {
			fetchNextPage();
		}
	}, [fetchNextPage, readOn]);
	useEffect(() => {
		if (!listed) {
			return;
		}
		const timer = window.setTimeout(() => {
			document
				.querySelector("[data-long-list] [data-selected]")
				?.scrollIntoView({ block: "center" });
		}, SCROLL_AFTER_MS);
		return () => window.clearTimeout(timer);
	}, [listed]);
}
