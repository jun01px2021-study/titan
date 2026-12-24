// The tabs of one server template: one page per thing (titantf/titan#1746).
// Plain data, so the page routes check an address with it too.
import type { SubNavItem } from "@/components/site/sub-nav";

import {
	ALL_SERVERS_HREF,
	ALL_SETTINGS_HREF,
	templateHref,
} from "../server-links";

/** The first tab, the map pool, is the template's own address. */
export const TEMPLATE_TABS = [
	"mission-pool",
	"plugins",
	"settings",
	"game-modes",
	"servers",
] as const;
export type TemplateTab = "map-pool" | (typeof TEMPLATE_TABS)[number];

const TITLES: Record<TemplateTab, string> = {
	"game-modes": "Game modes",
	"map-pool": "Map pool",
	"mission-pool": "Mission pool",
	plugins: "Plugins",
	servers: "Servers",
	settings: "Settings",
};

export const isTemplateTab = (
	value: string
): value is (typeof TEMPLATE_TABS)[number] =>
	TEMPLATE_TABS.some((tab) => tab === value);

export const templateTabs = (id: string): SubNavItem[] => [
	{ exact: true, href: templateHref(id), title: TITLES["map-pool"] },
	...TEMPLATE_TABS.map((tab) => ({
		href: `${templateHref(id)}/${tab}`,
		title: TITLES[tab],
	})),
];

/** All servers has no pools and no servers to pick: only these two. */
export const ALL_SERVERS_TABS: SubNavItem[] = [
	{ exact: true, href: ALL_SERVERS_HREF, title: TITLES.plugins },
	{ href: ALL_SETTINGS_HREF, title: TITLES.settings },
];
