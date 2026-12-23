"use client";

import { usePathname } from "next/navigation";
import {
	type Dispatch,
	type RefObject,
	type SetStateAction,
	useEffect,
	useRef,
	useState,
} from "react";

import { MARKET_SECTIONS, marketSectionOf } from "@/config/market-sections";
import { usePageTitle } from "@/hooks/use-page-title";

import {
	type MarketView,
	marketViewHref,
	parseMarketView,
	searchToParams,
} from "./filters";

/**
 * Take over what the address bar says when this view did not write it: Back
 * and Forward, a link to a section of the Market while the page is open, and
 * a page restored from history with the props of an older address.
 */
function adoptAddress(
	pathname: string,
	written: RefObject<string | null>,
	setView: Dispatch<SetStateAction<MarketView>>
) {
	const section = marketSectionOf(pathname);
	if (!section || window.location.pathname !== pathname) {
		return;
	}
	const { search } = window.location;
	const here = `${pathname}${search}`;
	if (here === written.current) {
		return;
	}
	written.current = here;
	const next = parseMarketView(searchToParams(search), section);
	setView((prev) =>
		marketViewHref(prev) === marketViewHref(next) ? prev : next
	);
}

/**
 * The market page's section, filters and sell deep link, kept in the page's
 * address: the section is the path (config/market-sections.ts).
 *
 * The server page parses the link once (`initial`) for the first HTML. From
 * then on a change is written with the History API, with no server round
 * trip: `replace` while typing, `push` for a step the viewer may want to go
 * back over (a tab, a page, a filter). The page passes the parsed link
 * instead of this hook reading `useSearchParams()`, which needs a Suspense
 * boundary that React reveals late.
 */
export function useMarketView(initial: MarketView) {
	const pathname = usePathname();
	const [view, setView] = useState(initial);
	/** The address this view last wrote or adopted. */
	const written = useRef<string | null>(null);
	const latest = useRef(view);
	usePageTitle(MARKET_SECTIONS[view.tab].title);

	useEffect(() => {
		latest.current = view;
	}, [view]);

	// After every render: a navigation re-renders this page, and the address
	// may no longer be the one this view wrote.
	useEffect(() => {
		adoptAddress(pathname, written, setView);
	});

	useEffect(() => {
		const onPop = () => adoptAddress(pathname, written, setView);
		window.addEventListener("popstate", onPop);
		return () => window.removeEventListener("popstate", onPop);
	}, [pathname]);

	const update = (
		change: (prev: MarketView) => MarketView,
		mode: "push" | "replace" = "push"
	) => {
		const next = change(latest.current);
		latest.current = next;
		setView(next);
		const url = marketViewHref(next);
		if (url === written.current) {
			return;
		}
		written.current = url;
		if (mode === "push") {
			window.history.pushState(null, "", url);
		} else {
			window.history.replaceState(null, "", url);
		}
	};

	return { update, view };
}
