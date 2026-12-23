"use client";

// `/inventory/me?inspect=<inventory id>` opens that item's window: the
// notification of a present (#1778) links to it. The address then loses it, so
// a reload or Back does not open the window again.
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";

const PARAM = "inspect";
const ITEM_ID = /^[a-f0-9]{24}$/i;

export function useAskedItem(open: (id: string) => void) {
	const asked = useSearchParams().get(PARAM);
	useEffect(() => {
		const url = new URL(window.location.href);
		// Read from the address itself: gone there means it is open already.
		if (!asked || url.searchParams.get(PARAM) !== asked) {
			return;
		}
		url.searchParams.delete(PARAM);
		window.history.replaceState(null, "", `${url.pathname}${url.search}`);
		if (ITEM_ID.test(asked)) {
			open(asked);
		}
	}, [asked, open]);
}
