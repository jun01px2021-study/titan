"use client";

import { SubNav, type SubNavItem } from "@/components/site/sub-nav";
import { MARKET_PAGES, type MarketPage } from "@/config/market-pages";
import { MARKET_SECTIONS, type MarketSection } from "@/config/market-sections";
import { isNavVisible } from "@/config/nav-rules";
import { OUTPOST_HREF } from "@/config/outpost-pages";
import { useFlags } from "@/hooks/use-flags";
import { useMe } from "@/hooks/use-me";
import { viewerOf } from "@/lib/staff-role";

import { type MarketView, marketViewHref } from "./filters";

/** The market page's own state: its tabs switch in place. */
interface InPlace {
	onTab: (tab: MarketSection) => void;
	view: MarketView;
}

function tabItem(page: MarketPage, inPlace?: InPlace): SubNavItem {
	const { tab } = page;
	if (tab === "tf2") {
		return { href: OUTPOST_HREF, title: page.title };
	}
	if (!tab) {
		return { href: page.href, title: page.title };
	}
	if (!inPlace) {
		return { exact: true, href: MARKET_SECTIONS[tab].path, title: page.title };
	}
	const { onTab, view } = inPlace;
	return {
		active: view.tab === tab,
		href: marketViewHref({ ...view, sell: "", tab }),
		onSelect: () => onTab(tab),
		title: page.title,
	};
}

/**
 * The tabs on every page of the Market: the same pages in the same order as
 * under Market in the sidebar (config/market-pages.ts, #1334), less the ones
 * that need an account while signed out. The sections of the Market
 * itself (config/market-sections.ts) switch in place (`inPlace`); each has its own address, so it can be opened in a
 * new tab or shared. The row scrolls sideways on a narrow phone.
 */
export function MarketTabs({ inPlace }: { inPlace?: InPlace }) {
	const viewer = viewerOf(useMe().data);
	const flags = useFlags();
	const items = MARKET_PAGES.filter((page) =>
		isNavVisible(page, viewer, flags)
	).map((page) => tabItem(page, inPlace));
	return <SubNav items={items} label="Market pages" />;
}
