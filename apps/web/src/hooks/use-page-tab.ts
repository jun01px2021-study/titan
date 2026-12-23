"use client";

import { usePathname } from "next/navigation";

import { usePageTitle } from "./use-page-title";

interface TabPage {
	path: string;
	title: string;
}

/**
 * Tabs with an address each (#1637) that switch in place: the open tab is the
 * page in the address bar, so Back, Forward, a reload and a shared link keep
 * it. `pages` is the area's one list (config/*-pages.ts); an address that is
 * not in it shows `fallback`. Selecting a tab leaves the old tab's filters
 * behind.
 */
export function usePageTab<Tab extends string>(
	pages: Readonly<Record<Tab, TabPage>>,
	fallback: Tab
) {
	const pathname = usePathname();
	const tab =
		(Object.keys(pages) as Tab[]).find((key) => pages[key].path === pathname) ??
		fallback;
	usePageTitle(pages[tab].title);
	const select = (next: Tab) =>
		window.history.pushState(null, "", pages[next].path);
	return [tab, select] as const;
}
