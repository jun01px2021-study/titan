import {
	BellIcon,
	CalendarCheckIcon,
	CalendarIcon,
	CastleIcon,
	CrownIcon,
	FlameIcon,
	Gamepad2Icon,
	GavelIcon,
	HammerIcon,
	HouseIcon,
	ImagesIcon,
	InfoIcon,
	LibraryBigIcon,
	LibraryIcon,
	MedalIcon,
	MegaphoneIcon,
	MessageCircleIcon,
	MessageSquareIcon,
	MessagesSquareIcon,
	PackageIcon,
	PackageOpenIcon,
	ScrollIcon,
	SearchIcon,
	ShoppingBagIcon,
	SmileIcon,
	StoreIcon,
	TrophyIcon,
	UsersIcon,
} from "lucide-react";

import { EXTERNAL_LINKS } from "@/lib/legacy-redirects";

import { siteNavGroups } from "./nav-groups-site";
import type { NavGroup } from "./nav-types";

/**
 * Sidebar + command palette navigation. Every page route is reachable from
 * here or from an in-page tab/link of the section it belongs to (detail,
 * edit and "new" pages, casino fair/history tabs and settings tabs).
 */
export const navGroups: NavGroup[] = [
	{
		items: [
			{
				// Signed out, `/` is the landing and the feed lives at /activity.
				// Signed in, `/` is the feed and /activity sends you there.
				children: [{ href: "/activity", signedOut: true, title: "Feed" }],
				href: "/",
				icon: HouseIcon,
				keywords: ["activity", "feed", "posts"],
				title: "Home",
			},
			{ href: "/search", icon: SearchIcon, title: "Search" },
			{
				auth: true,
				href: "/notifications",
				icon: BellIcon,
				title: "Notifications",
			},
		],
		title: "Home",
	},
	{
		items: [
			{
				href: "/forum",
				icon: MessagesSquareIcon,
				title: "Forum",
			},
			{
				// The blog and patch notes are the hub filtered to their type
				// (the old /blog and /patches lists redirect there).
				children: [
					{
						href: "/titan-2",
						keywords: ["major update", "titan 2", "update", "launch"],
						title: "TITAN 2.0",
					},
					{
						href: "/updates?type=blog",
						keywords: ["news", "articles"],
						title: "Blog",
					},
					{
						href: "/updates?type=patch",
						keywords: ["patches", "changelog"],
						title: "Patch notes",
					},
					{
						href: "/return-of-the-legends",
						keywords: ["major update", "legends", "update"],
						title: "Return of the Legends",
					},
				],
				href: "/updates",
				icon: MegaphoneIcon,
				keywords: ["news", "blog", "patches", "patch notes"],
				title: "Updates",
			},
			{ href: "/chat", icon: MessageSquareIcon, title: "Chat" },
			{
				href: "/profiles",
				icon: UsersIcon,
				keywords: ["players", "users"],
				title: "Profiles",
			},
			{
				href: "/bans",
				icon: GavelIcon,
				keywords: ["banned", "sourcebans", "cheaters"],
				title: "Ban Board",
			},
			{
				children: [
					{
						href: "/leaderboards/seasons",
						keywords: ["season", "season xp", "season level"],
						title: "Seasons",
					},
					{ href: "/leaderboards/activity", title: "Activity" },
					{ href: "/leaderboards/arcade", title: "Arcade" },
					{ href: "/leaderboards/countries", title: "Countries" },
					{ href: "/leaderboards/dodgeball", title: "Dodgeball" },
					{
						href: "/titles",
						keywords: ["title of the day", "region owners"],
						title: "Titles",
					},
					{
						href: "/leaderboards/titles",
						keywords: ["titles leaderboard", "most titles"],
						title: "Most titles",
					},
					// A tab of the Overall board (was the /couples page); the
					// command palette lists it, the menus do not.
					{
						href: "/leaderboards?tab=couples",
						keywords: ["couples", "weddings", "marriage"],
						title: "Couples",
					},
				],
				href: "/leaderboards",
				icon: TrophyIcon,
				title: "Leaderboards",
			},
			{
				children: [
					{ href: "/calendar", title: "Calendar" },
					{ href: "/raids", title: "Raids" },
					{
						href: "/advent",
						keywords: ["christmas", "december", "doors"],
						title: "Advent calendar",
					},
					{
						href: "/secret-santa",
						keywords: ["christmas", "gift exchange"],
						title: "Secret Santa",
					},
					{ href: "/thanks", keywords: ["thank you"], title: "2026 Gathering" },
					{ auth: true, href: "/events/my", title: "My events" },
					{
						auth: true,
						href: "/events/participated",
						title: "Participated",
					},
					{ auth: true, href: "/events/new", title: "New event" },
				],
				href: "/events",
				icon: CalendarIcon,
				title: "Events",
			},
			{
				children: [
					{
						href: "/workshop/collections",
						keywords: ["map packs", "sets"],
						title: "Collections",
					},
					{
						href: "/workshop/contracts",
						keywords: ["player contracts", "player jobs", "escrow"],
						title: "Workshop contracts",
					},
					{
						href: "/workshop/designer",
						keywords: ["name tag", "paint", "dye", "sound", "make an item"],
						title: "Item Designer",
					},
					{ href: "/votes", keywords: ["polls"], title: "Votes" },
					{ auth: true, href: "/workshop/favourites", title: "Favourites" },
					{ auth: true, href: "/votes?scope=mine", title: "My votes" },
				],
				href: "/workshop",
				icon: HammerIcon,
				keywords: ["maps", "submissions"],
				title: "Workshop",
			},
			// Guilds wait on an API switch: off, the row is hidden (isNavVisible)
			// and /guilds redirects to /leaderboards; on, it is a rail section
			// (PRIMARY_NAV_HREFS). Factions are guilds now (/factions redirects).
			{
				href: "/guilds",
				icon: CastleIcon,
				keywords: [
					"clans",
					"guild leaderboard",
					"guild",
					"team",
					"hq",
					"factions",
				],
				newBadge: "guilds",
				title: "Guilds",
			},
			{ href: "/emotes", icon: SmileIcon, title: "Emotes" },
			{
				// The two picture walls; each is a tab of the other.
				children: [
					{
						href: "/history",
						keywords: ["old site", "old titan", "archive"],
						title: "Titan history",
					},
				],
				href: "/weare",
				icon: ImagesIcon,
				keywords: ["gallery", "screenshots", "pictures", "weare", "artwork"],
				title: "We are Titan",
			},
			{
				// The landing for signed-in players (titan#452), in More from Titan.
				// Signed out, `/` is the landing, so the row stays out of the menus.
				auth: true,
				href: "/about",
				icon: InfoIcon,
				keywords: ["landing", "welcome", "what is titan", "front page"],
				title: "About Titan",
			},
			{
				// The Titan Universe guide on universe.titan.tf (GitBook): a row
				// of More from Titan in the account menu ("Explore" signed out).
				external: true,
				href: EXTERNAL_LINKS.universe,
				icon: LibraryIcon,
				keywords: ["wiki", "guide", "game modes", "gamemodes", "lore"],
				title: "Universe",
			},
			{
				// The community Discord and the Steam group: rows of More from
				// Titan, out of the account menu's foot since #1054.
				external: true,
				href: EXTERNAL_LINKS.discord,
				icon: MessageCircleIcon,
				keywords: ["discord", "chat", "community", "voice"],
				title: "Discord",
			},
			{
				external: true,
				href: EXTERNAL_LINKS.steamGroup,
				icon: UsersIcon,
				keywords: ["steam", "group", "announcements", "community"],
				title: "Steam group",
			},
		],
		title: "Community",
	},
	{
		items: [
			{
				children: [
					// The Shop's cart button opens it; out of the rail (#1334).
					{ auth: true, href: "/cart", paletteOnly: true, title: "Cart" },
					{
						href: "/supply",
						keywords: ["limited", "crates", "delivery"],
						title: "Supply Store",
					},
					{ href: "/gifts", keywords: ["gift cards"], title: "Gifts" },
					{
						auth: true,
						href: "/bank",
						keywords: ["gems", "exchange", "wallet", "cheat codes"],
						title: "Bank",
					},
					{ auth: true, href: "/promotions", title: "Promotions" },
					{ auth: true, href: "/orders", title: "Orders" },
					{
						auth: true,
						href: "/bank/history",
						keywords: ["history", "transactions", "xp", "credits", "coins"],
						title: "Ledger",
					},
					{
						auth: true,
						href: "/bank/tickets",
						keywords: ["rewards", "reward tickets", "titan+", "plus"],
						title: "Reward tickets",
					},
				],
				href: "/shop",
				icon: ShoppingBagIcon,
				keywords: ["store", "buy"],
				title: "Shop",
			},
			{
				children: [
					{
						href: "/market?tab=tf2",
						keywords: ["trade posts", "trading", "tf2 items", "wanted", "have"],
						title: "The Outpost",
					},
					{
						auth: true,
						href: "/market/orders",
						keywords: ["buy orders", "sales"],
						title: "Your orders",
					},
					// Trades between players sit with the Market (#1335; until then a
					// page of Inventory).
					{
						auth: true,
						href: "/trading",
						keywords: ["trading", "offers"],
						// A new offer starts from a profile or an item; the empty
						// offer page is out of the rail (#1334).
						pages: [
							{
								auth: true,
								href: "/trading/new",
								paletteOnly: true,
								title: "New trade",
							},
						],
						title: "Trade",
					},
				],
				href: "/market",
				icon: StoreIcon,
				keywords: ["black market", "mystery boxes"],
				title: "Market",
			},
			{
				href: "/items",
				icon: LibraryBigIcon,
				keywords: ["item catalog", "item database", "all items", "wiki"],
				title: "Item Catalog",
			},
			{
				href: "/drops",
				icon: PackageOpenIcon,
				keywords: [
					"recent drops",
					"unboxes",
					"loot",
					"item history",
					"ownership",
					"serial",
				],
				title: "Drops",
			},
			{
				auth: true,
				children: [
					{
						auth: true,
						href: "/loadout",
						keywords: [
							"wardrobe",
							"cosmetics",
							"flair",
							"stances",
							"taunts",
							"unusual",
							"avatar",
							"site look",
							"wallet leather",
							"page background",
						],
						title: "Loadout",
					},
					{ auth: true, href: "/collection", title: "Collection" },
					{
						auth: true,
						href: "/inventory/medals",
						keywords: ["badges", "3d badges", "achievements"],
						title: "Medals",
					},
					{ auth: true, href: "/inventory/cards", title: "Cards" },
					{ auth: true, href: "/chemistry", title: "Chemistry" },
					{ auth: true, href: "/inventory/search", title: "Find items" },
				],
				href: "/inventory",
				icon: PackageIcon,
				keywords: ["chests", "unbox", "mystery boxes"],
				title: "Inventory",
			},
			{
				// The casino, crates and arcade are 18+: hidden for under-18 players.
				adultOnly: true,
				children: [
					{
						href: "/arcade/farm",
						keywords: ["farm", "crops", "seeds", "drips", "arcade"],
						title: "Titan Farm",
					},
					{
						href: "/arcade/climb",
						keywords: ["tower", "daily game"],
						title: "The Climb",
					},
					{ href: "/arcade/fortune", title: "Fort Fortune" },
					{ href: "/arcade/coinflips", title: "Coinflips" },
					{ href: "/arcade/jackpot", title: "Jackpot" },
					{ href: "/arcade/lottery", title: "Lottery" },
					{ href: "/arcade/breakthesafe", title: "Break the Safe" },
					{ href: "/arcade/giveaways", title: "Giveaways" },
				],
				href: "/arcade",
				icon: Gamepad2Icon,
				keywords: ["casino", "games", "minigame", "climb", "daily game"],
				newBadge: "arcade",
				title: "Arcade",
			},
			{
				href: "/battlepass",
				icon: MedalIcon,
				keywords: ["battle pass", "tiers", "rewards"],
				title: "Battle Passes",
			},
			{
				children: [
					{
						href: "/contracts/daily",
						keywords: ["quests", "dailies", "drops"],
						title: "Daily contracts",
					},
					{
						href: "/contracts/campaign",
						keywords: ["challenges", "campaigns", "community goal"],
						title: "Campaign contracts",
					},
					{
						href: "/contracts/bounties",
						keywords: ["jobs", "job market", "bounties", "side contracts"],
						title: "Contract market",
					},
					{
						// Campaign contracts' header links it; out of the rail (#1334).
						href: "/contracts/campaign/law-modules",
						keywords: ["law"],
						paletteOnly: true,
						title: "LAW modules",
					},
				],
				href: "/contracts",
				icon: ScrollIcon,
				keywords: ["quests", "jobs", "challenges", "bounties", "market"],
				title: "Contracts",
			},
			{
				auth: true,
				href: "/dailies",
				icon: CalendarCheckIcon,
				keywords: ["daily", "rewards"],
				title: "Dailies",
			},
			{
				href: "/rebirth",
				icon: FlameIcon,
				keywords: ["prestige", "level", "xp boost", "reset"],
				title: "Rebirth",
			},
			{
				children: [
					{
						auth: true,
						href: "/loadout?tab=site",
						keywords: [
							"titan+ settings",
							"custom title",
							"name colour",
							"trail",
						],
						title: "Personalize",
					},
				],
				href: "/plus",
				icon: CrownIcon,
				keywords: ["plus", "premium"],
				title: "Titan+",
			},
		],
		title: "Economy",
	},
	...siteNavGroups,
];
