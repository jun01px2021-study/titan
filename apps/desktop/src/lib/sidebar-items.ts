// The sidebar's list, the same layout as titan.tf's rail (#742): Home, then
// Community, Chat and Market as main rows, then one short list. The Trade
// Outpost, Inventory, Loadout, Bank and Shop follow Market in the site's order,
// each with the site's pages under it (#1635). Stats, Maps, Events, We are
// Titan, Sponsored servers and Creator sponsorship sit under Community and show
// under it while it is open. Chat is a main row of its own again, as on the
// site since 18 Dec. Studio (with the HUD builder as its tab) is in the
// account menu; the bell sits beside the account button. Servers, the
// site's Play page (titan.tf/servers, #944) with the launcher's own ping, is
// in the PLAY button's menu (#1505), not a row of this list.
// Account and Settings are in the account menu (signed out: the gear beside
// Sign in), not in this list (#1137), until the player moves them here (#849,
// lib/nav-places.ts).
import {
	ArrowLeftRightIcon,
	BadgePercentIcon,
	CalendarIcon,
	ChartColumnIcon,
	CirclePlusIcon,
	ClapperboardIcon,
	CrosshairIcon,
	DownloadIcon,
	FlaskConicalIcon,
	FolderOpenIcon,
	GiftIcon,
	HandshakeIcon,
	HeartHandshakeIcon,
	HomeIcon,
	ImagesIcon,
	LandmarkIcon,
	LibraryBigIcon,
	LibraryIcon,
	type LucideIcon,
	MapIcon,
	MedalIcon,
	MessageSquareIcon,
	MessagesSquareIcon,
	NewspaperIcon,
	PackageIcon,
	PackageSearchIcon,
	ReceiptTextIcon,
	ScrollTextIcon,
	ServerIcon,
	SettingsIcon,
	ShirtIcon,
	ShoppingBagIcon,
	SquareUserIcon,
	StoreIcon,
	TicketIcon,
	TruckIcon,
	UserIcon,
	WalletCardsIcon,
} from "lucide-react";

export interface NavItem {
	/** Hidden while signed out, as on titan.tf: the page is the player's own. */
	auth?: true;
	/** Pages listed under the item while it or one of them is open. */
	children?: readonly NavItem[];
	icon: LucideIcon;
	id: string;
	label: string;
	/** The launcher page it opens, when that is not its id. */
	page?: string;
	/** The part of titan.tf the item stands for, when `site` is a page in it. */
	root?: string;
	/** A titan.tf page (`/forum`), shown in the site view (pages/site.tsx). */
	site?: string;
}

/**
 * The Supply Store, under the Shop. It was a main row called `supply` before
 * #1635, which every sidebar saved then lists (nav-layout.ts carries it over).
 */
export const SUPPLY_ID = "supply-store";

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
				icon: ServerIcon,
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
		children: [
			{
				auth: true,
				icon: CirclePlusIcon,
				id: "outpost.new",
				label: "New trade",
				site: "/outpost/new",
			},
			{
				auth: true,
				icon: ArrowLeftRightIcon,
				id: "trading",
				label: "Trade offers",
				site: "/trading",
			},
		],
		icon: HandshakeIcon,
		id: "outpost",
		label: "Trade Outpost",
		site: "/outpost",
	},
	{
		auth: true,
		children: [
			{
				auth: true,
				icon: LibraryIcon,
				id: "collection",
				label: "Collection",
				site: "/collection",
			},
			{
				auth: true,
				icon: MedalIcon,
				id: "medals",
				label: "Medals",
				site: "/inventory/medals",
			},
			{
				auth: true,
				icon: WalletCardsIcon,
				id: "cards",
				label: "Cards",
				site: "/inventory/cards",
			},
			{
				auth: true,
				icon: FlaskConicalIcon,
				id: "chemistry",
				label: "Chemistry",
				site: "/chemistry",
			},
			{
				auth: true,
				icon: PackageSearchIcon,
				id: "find-items",
				label: "Find items",
				site: "/inventory/search",
			},
			{
				auth: true,
				icon: TicketIcon,
				id: "reward-tickets",
				label: "Reward tickets",
				site: "/bank/tickets",
			},
		],
		icon: PackageIcon,
		id: "inventory",
		label: "Inventory",
		site: "/inventory",
	},
	{
		auth: true,
		icon: ShirtIcon,
		id: "loadout",
		label: "Loadout",
		site: "/loadout",
	},
	{
		auth: true,
		children: [
			{
				auth: true,
				icon: ReceiptTextIcon,
				id: "orders",
				label: "Orders",
				site: "/orders",
			},
			{
				auth: true,
				icon: ScrollTextIcon,
				id: "ledger",
				label: "Ledger",
				site: "/bank/history",
			},
		],
		icon: LandmarkIcon,
		id: "bank",
		label: "Bank",
		site: "/bank",
	},
	{
		children: [
			{
				icon: LibraryBigIcon,
				id: "items",
				label: "Item Catalog",
				site: "/items",
			},
			{
				icon: TruckIcon,
				id: SUPPLY_ID,
				label: "Supply Store",
				site: "/supply",
			},
			{ icon: GiftIcon, id: "gifts", label: "Gifts", site: "/gifts" },
			{
				auth: true,
				icon: BadgePercentIcon,
				id: "promotions",
				label: "Promotions",
				site: "/promotions",
			},
		],
		icon: ShoppingBagIcon,
		id: "shop",
		label: "Shop",
		site: "/shop",
	},
	{ icon: NewspaperIcon, id: "feed", label: "Feed" },
	{ icon: DownloadIcon, id: "downloads", label: "Downloads" },
	{ icon: CrosshairIcon, id: "huds", label: "HUDs" },
	{ icon: FolderOpenIcon, id: "custom", label: "Installations" },
];

export const PROFILE_ID = "menu.profile";
/** Settings always shows: it is the way back to everything else. */
export const SETTINGS_ID = "menu.settings";

/**
 * The account menu's own pages. Their ids start with `menu.`: sidebars saved
 * before #1137 list `account` and `settings`, which had rows there then, and
 * those must not read as moved. Profile needs a linked Steam account.
 */
export const accountItems = (steamId?: string | null): readonly NavItem[] => [
	{ icon: UserIcon, id: "menu.account", label: "Account", page: "account" },
	{
		icon: SquareUserIcon,
		id: PROFILE_ID,
		label: "Profile",
		site: steamId ? `/u/${steamId}` : "/u",
	},
	{
		icon: ClapperboardIcon,
		id: "menu.studio",
		label: "Studio",
		root: "/studio",
		site: "/studio/film",
	},
	{ icon: SettingsIcon, id: SETTINGS_ID, label: "Settings", page: "settings" },
];

/** The server list's address, which Servers in PLAY's menu opens (#1505). */
export const SERVERS_PLACE = "site/servers";

/** Where an item leads, as the address shows it: `site/forum`, `chat`. */
export const placeOfItem = (item: NavItem) =>
	item.site ? `site${item.site}` : (item.page ?? item.id);

/** How much of the address `current` an item stands for; 0 when none of it. */
const matchOf = (item: NavItem, current: string): number => {
	const place = item.root ? `site${item.root}` : placeOfItem(item);
	return current === place || current.startsWith(`${place}/`)
		? place.length
		: 0;
};

export interface ActiveNav {
	/** The open page under a main tab, if one is open. */
	child: string | null;
	/** The open item of the list (the tab, when a page under it is open). */
	top: string | null;
}

/**
 * What the address `current` (`site/leaderboards/seasons`, `chat`) has open:
 * the most exact one, so Reward tickets (`/bank/tickets`) light the Inventory
 * they are under and not the Bank, and Back and Forward keep the right row lit.
 */
export function activeNav(
	items: readonly NavItem[],
	current: string
): ActiveNav {
	let open: ActiveNav = { child: null, top: null };
	let best = 0;
	for (const item of items) {
		for (const page of [item, ...(item.children ?? [])]) {
			const match = matchOf(page, current);
			if (match > best) {
				best = match;
				open = { child: page === item ? null : page.id, top: item.id };
			}
		}
	}
	return open;
}

/**
 * The server list (or a page of it, `site/servers/parties`) is open, so
 * Servers in PLAY's menu is lit. Sponsored servers stays Community's.
 */
export const isServersPlace = (current: string) =>
	(current === SERVERS_PLACE || current.startsWith(`${SERVERS_PLACE}/`)) &&
	activeNav(SIDEBAR_ITEMS, current).top === null;
