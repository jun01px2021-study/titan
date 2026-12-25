// The sidebar's list (#1672): the launcher's own seven rows and nothing else.
// Every other page of titan.tf stays on the site: Search above the list
// (Ctrl K) finds it, and links to it open in the window. Servers, the site's
// Play page (titan.tf/servers, #944) with the launcher's own ping, is in the
// PLAY button's menu (#1505); the bell sits beside the account button.
// Account and Settings are in the account menu (signed out: the gear beside
// Sign in), not in this list (#1137), until the player moves them here (#849,
// lib/nav-places.ts).
import {
	ClapperboardIcon,
	CrosshairIcon,
	DownloadIcon,
	FolderOpenIcon,
	HomeIcon,
	type LucideIcon,
	MessageSquareIcon,
	NewspaperIcon,
	SettingsIcon,
	SquareUserIcon,
	UserIcon,
} from "lucide-react";

export interface NavItem {
	/** What the player put under the item (#849): listed while it is open. */
	children?: readonly NavItem[];
	/** The titan.tf page whose news a page of the launcher's own counts. */
	counts?: string;
	icon: LucideIcon;
	id: string;
	label: string;
	/** The launcher page it opens, when that is not its id. */
	page?: string;
	/** The part of titan.tf the item stands for, when `site` is a page in it. */
	root?: string;
	/** A titan.tf page (`/studio/film`), shown in the site view (pages/site.tsx). */
	site?: string;
}

export const SIDEBAR_ITEMS: readonly NavItem[] = [
	{ icon: HomeIcon, id: "home", label: "Home" },
	{
		counts: "/messages",
		icon: MessageSquareIcon,
		id: "chat",
		label: "Chat",
	},
	{ icon: NewspaperIcon, id: "feed", label: "Feed" },
	{ icon: DownloadIcon, id: "downloads", label: "Downloads" },
	{ icon: CrosshairIcon, id: "huds", label: "HUDs" },
	{ icon: FolderOpenIcon, id: "custom", label: "Installations" },
	// Not `menu.studio`, its id while it was in the account menu: a layout saved
	// then lists that one there, and Studio is a main row for everyone now.
	{
		icon: ClapperboardIcon,
		id: "studio",
		label: "Studio",
		root: "/studio",
		site: "/studio/film",
	},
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
	{ icon: SettingsIcon, id: SETTINGS_ID, label: "Settings", page: "settings" },
];

/** The server list's address, which Servers in PLAY's menu opens (#1505). */
export const SERVERS_PLACE = "site/servers";

/** Where an item leads, as the address shows it: `site/studio/film`, `chat`. */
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
	/** The open item under a main row, if one is open. */
	child: string | null;
	/** The open item of the list (the main row, when one under it is open). */
	top: string | null;
}

/**
 * What the address `current` (`site/studio/hud`, `chat`) has open: the most
 * exact one, so Back and Forward keep the right row lit.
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

/** The server list or a page of it is open: Servers in PLAY's menu is lit. */
export const isServersPlace = (current: string) =>
	current === SERVERS_PLACE || current.startsWith(`${SERVERS_PLACE}/`);
