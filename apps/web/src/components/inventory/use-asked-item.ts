"use client";

// `/inventory/me?inspect=<inventory id>` opens that item's window: the
// notification of a present (#1778) links to it. `?show=<inventory id>` marks
// it in the grid instead ("Show in inventory"). The address then loses it, so a
// reload or Back does not do it again.
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

const ITEM_ID = /^[a-f0-9]{24}$/i;
/** The item window closes first: it puts the page back where it was. */
const SCROLL_AFTER_MS = 300;

export function useAskedItem(
	param: "inspect" | "show",
	open: (id: string) => void
) {
	const asked = useSearchParams().get(param);
	useEffect(() => {
		const url = new URL(window.location.href);
		// Read from the address itself: gone there means it is open already.
		if (!asked || url.searchParams.get(param) !== asked) {
			return;
		}
		url.searchParams.delete(param);
		window.history.replaceState(null, "", `${url.pathname}${url.search}`);
		if (ITEM_ID.test(asked)) {
			open(asked);
		}
	}, [asked, open, param]);
}

/** The item `?show=` asks for, until something else is chosen. */
export function useShownItem(onShow: () => void) {
	const [id, setId] = useState("");
	useAskedItem("show", (asked) => {
		onShow();
		setId(asked);
	});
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
