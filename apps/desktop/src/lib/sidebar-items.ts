// The sidebar's list, the same layout as titan.tf's rail (#742): Home, then
// Community, Chat and Market as main rows, then one short list. The Supply
// Store (titan.tf/supply, its daily drop and deals, #939) follows Market. Stats, Maps,
// Events, We are Titan, Sponsored servers and Creator sponsorship sit under
// Community and show under it while it is open. Chat is a main row of its own again, as
// on the site since 18 Dec. Studio (with the HUD builder as its tab) is in the
// account menu; the bell sits beside the account button. Servers, the
// site's Play page (titan.tf/servers, #944) with the launcher's own ping, is
// the lightning button beside PLAY (#1266), not a row of this list.
// Account and Settings are in the account menu (signed out: the gear beside
// Sign in), not in this list (#1137).
import {
	CalendarIcon,
	ChartColumnIcon,
	CrosshairIcon,
	DownloadIcon,
	FolderOpenIcon,
	HandshakeIcon,
	HeartHandshakeIcon,
	HomeIcon,
	ImagesIcon,
	type LucideIcon,
	MapIcon,
	MessageSquareIcon,
	MessagesSquareIcon,
	NewspaperIcon,
	PackageOpenIcon,
	StoreIcon,
} from "lucide-react";

export interface NavItem {
	/** Pages listed under the item while it or one of them is open. */
	children?: readonly NavItem[];
	icon: LucideIcon;
	id: string;
	label: string;
	/** A titan.tf page (`/forum`), shown in the site view (pages/site.tsx). */
	site?: string;
}

export const SIDEBAR_ITEMS: readonly NavItem[] = [
	{ icon: HomeIcon, id: "home", label: "Home" },
	{
		children: [
			{
				icon: ChartColumnIcon,
				id: "stats",
				label: "Stats",
				site: "/leaderboards",
			},
			{ icon: MapIcon, id: "maps", label: "Maps", site: "/maps" },
			{ icon: CalendarIcon, id: "events", label: "Events", site: "/events" },
			{ icon: ImagesIcon, id: "weare", label: "We are Titan", site: "/weare" },
			{
				icon: HandshakeIcon,
				id: "sponsored",
				label: "Sponsored servers",
				site: "/servers/sponsored",
			},
			{
				icon: HeartHandshakeIcon,
				id: "sponsorship",
				label: "Creator sponsorship",
				site: "/sponsorship",
			},
		],
		icon: MessagesSquareIcon,
		id: "community",
		label: "Community",
		site: "/forum",
	},
	{ icon: MessageSquareIcon, id: "chat", label: "Chat" },
	{ icon: StoreIcon, id: "market", label: "Market", site: "/market" },
	{
		icon: PackageOpenIcon,
		id: "supply",
		label: "Supply Store",
		site: "/supply",
	},
	{ icon: NewspaperIcon, id: "feed", label: "Feed" },
	{ icon: DownloadIcon, id: "downloads", label: "Downloads" },
	{ icon: CrosshairIcon, id: "huds", label: "HUDs" },
	{ icon: FolderOpenIcon, id: "custom", label: "Installations" },
];

/** The server list's address, which the button beside PLAY opens (#1266). */
export const SERVERS_PLACE = "site/servers";

/** Where an item leads, as the address shows it: `site/forum`, `chat`. */
export const placeOfItem = (item: NavItem) =>
	item.site ? `site${item.site}` : item.id;

const isAt = (item: NavItem, current: string) => {
	const place = placeOfItem(item);
	return current === place || current.startsWith(`${place}/`);
};

export interface ActiveNav {
	/** The open page under a main tab, if one is open. */
	child: string | null;
	/** The open item of the list (the tab, when a page under it is open). */
	top: string | null;
}

/**
 * What the address `current` (`site/leaderboards/seasons`, `chat`) has open:
 * the page under a tab wins over the tab, so Back and Forward keep the right
 * row lit.
 */
export function activeNav(
	items: readonly NavItem[],
	current: string
): ActiveNav {
	for (const item of items) {
		const child = item.children?.find((c) => isAt(c, current));
		if (child) {
			return { child: child.id, top: item.id };
		}
	}
	const top = items.find((item) => isAt(item, current));
	return { child: null, top: top?.id ?? null };
}

/**
 * The server list (or a page of it, `site/servers/parties`) is open, so the
 * Servers button beside PLAY is lit. Sponsored servers stays Community's.
 */
export const isServersPlace = (current: string) =>
	(current === SERVERS_PLACE || current.startsWith(`${SERVERS_PLACE}/`)) &&
	activeNav(SIDEBAR_ITEMS, current).top === null;
