"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useRef } from "react";

const PARAM = "loadouts";
export const SHEET_VIEWS = [
	{ id: "mine", name: "My loadouts" },
	{ id: "browse", name: "Browse" },
] as const;
export type SheetView = (typeof SHEET_VIEWS)[number]["id"];

/**
 * Which list of loadouts the sheet shows, kept in the address
 * (`?loadouts=mine`): Back closes the sheet, a reload opens it again, and the
 * step from one list to the other leaves no extra step in the history.
 */
export function useSheetView(): [
	SheetView | null,
	(next: SheetView | null) => void,
] {
	const asked = useSearchParams().get(PARAM);
	const pathname = usePathname();
	const view = SHEET_VIEWS.find(({ id }) => id === asked)?.id ?? null;
	/** This page put the open sheet in the history, so Back takes it out. */
	const pushed = useRef<boolean>(false);

	const setView = (next: SheetView | null) => {
		const url = new URL(window.location.href);
		if (next === null) {
			if (pushed.current) {
				pushed.current = false;
				window.history.back();
				return;
			}
			url.searchParams.delete(PARAM);
			window.history.replaceState(null, "", `${pathname}${url.search}`);
			return;
		}
		url.searchParams.set(PARAM, next);
		if (view) {
			window.history.replaceState(null, "", url);
			return;
		}
		window.history.pushState(null, "", url);
		pushed.current = true;
	};
	return [view, setView];
}
