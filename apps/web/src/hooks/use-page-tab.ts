"use client";

import { usePathname } from "next/navigation";

import { listHref } from "@/lib/search-query";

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
 * behind; `query` is what the new one starts with. `area` is the part a
 * layout adds to its pages' titles ("Admin").
 */
export function usePageTab<Tab extends string>(
	pages: Readonly<Record<Tab, TabPage>>,
	fallback: NoInfer<Tab>,
	area?: string
) {
	const pathname = usePathname();
	const tab =
		(Object.keys(pages) as Tab[]).find((key) => pages[key].path === pathname) ??
		fallback;
	const { title } = pages[tab];
	usePageTitle(area ? `${title} · ${area}` : title);
	const select = (next: Tab, query: Readonly<Record<string, string>> = {}) =>
		window.history.pushState(null, "", listHref(pages[next].path, query));
	return [tab, select] as const;
}
