/**
 * Every setting a player has on their titan.tf account, defined once: the
 * game servers, the website and the launcher all read this list (issue #668).
 * `GET` and `PATCH /api/core/player-settings` take and answer exactly these
 * keys, and the settings pages and menus draw their rows from it.
 *
 * Add a setting here first, then its stored path in
 * `apps/server/src/services/core/player-settings.ts`.
 *
 * Not in the list: favourite servers (`/api/servers/favorites`), notification
 * and email choices (`/api/core/settings/notifications`, `/email`), profile
 * text, and what belongs to one PC (TF2 folder, downloads at once, close to
 * tray and the like), which the launcher keeps to itself.
 *
 * Its types and sections are in `player-setting-types.ts`, the one import:
 * client code loads this file, so neither may import more (zod-free.test.ts).
 */

import type {
	PlayerSetting,
	SettingAccess,
	SettingOption,
	SettingSectionId,
	SettingSurface,
} from "./player-setting-types";

export {
	PLAYER_SETTING_SECTIONS,
	type PlayerSetting,
	type SettingAccess,
	type SettingOption,
	type SettingSectionId,
	type SettingSurface,
} from "./player-setting-types";

/* --------------------------------- builders -------------------------------- */

const flag = <K extends string>(
	key: K,
	label: string,
	fallback: boolean,
	extra: {
		description?: string;
		inverted?: boolean;
		needsStamp?: boolean;
		seasonal?: boolean;
	} = {}
) => ({ ...extra, default: fallback, key, label, type: "boolean" as const });

const percent = <K extends string>(key: K, label: string, min: number) => ({
	default: 100,
	key,
	label,
	max: 100,
	min,
	step: 10,
	type: "integer" as const,
	unit: "%" as const,
});

/** A choice stored as a number: the options count up from 0. */
const pick = <K extends string>(
	key: K,
	label: string,
	fallback: number,
	labels: readonly string[]
) => ({
	default: fallback,
	key,
	label,
	options: labels.map((text, value) => ({ label: text, value })),
	type: "choice" as const,
});

const colour = <K extends string>(
	key: K,
	label: string,
	description?: string
) => ({
	default: "",
	...(description ? { description } : {}),
	key,
	label,
	type: "colour" as const,
});

/** Gives a section's rows what they share. */
const rows = <T extends { key: string }>(
	section: SettingSectionId,
	usedBy: readonly SettingSurface[],
	items: readonly T[],
	access: SettingAccess = "everyone"
) => items.map((item) => ({ access, section, usedBy, ...item }));

/* ---------------------------------- options --------------------------------- */

const DROPS = ["Off", "All", "Summary", "Total"];

/** The leathers of the site's wallet (#968), stored as 0 to 3. */
export const WALLET_LEATHERS = ["Onyx", "Saddle", "Oxblood", "Sage"];

/** What a player may show in front of their name in game chat, from -1. */
const CHAT_PREFIXES: readonly SettingOption<number>[] = [
	{ label: "None", value: -1 },
	{ label: "Random", value: 0 },
	{ label: "Level Tier", value: 1 },
	{ label: "Level", value: 2 },
	{ label: "XP", value: 3 },
	{ label: "Rank", value: 4 },
	{ label: "National Rank", value: 5 },
	{ label: "Credits", value: 6 },
	{ label: "Gems", value: 7 },
	{ label: "Kills", value: 8 },
	{ label: "Assists", value: 9 },
	{ label: "Deaths", value: 10 },
	{ label: "Rounds Won", value: 11 },
	{ label: "Kill-Death Ratio", value: 12 },
	{ label: "Robot Kills", value: 13 },
	{ label: "Robot Assists", value: 14 },
	{ label: "Robot Deaths", value: 15 },
	{ label: "Robot Kill-Death Ratio", value: 16 },
	{ label: "2 Letter Country Code", value: 17 },
	{ label: "3 Letter Country Code", value: 18 },
	{ label: "YouTuber", value: 19 },
	{ label: "Twitch Streamer", value: 20 },
	{ access: "plus", label: "Titan+", value: 21 },
	{ access: "mod", label: "Staff", value: 22 },
	{ access: "mod", label: "Mod", value: 23 },
	{ access: "admin", label: "Admin", value: 24 },
	{ access: "root", label: "Developer", value: 25 },
	// Everyone may pick it; the tag shows for a Contributor, "I ♥ Contributors"
	// for the rest, like YouTuber (#814, #1342).
	{ label: "Contributor", value: 26 },
];

/** Colour names of the old site; `grey` is its word for "no colour". */
const colourNames = (grey: string): readonly SettingOption<string>[] => [
	{ label: grey, value: "grey" },
	{ label: "Red", value: "red" },
	{ label: "Yellow", value: "yellow" },
	{ label: "Green", value: "green" },
	{ label: "Cyan", value: "cyan" },
	{ label: "Teal", value: "teal" },
	{ label: "Cobalt", value: "blue" },
	{ label: "Indigo", value: "indigo" },
	{ label: "Purple", value: "purple" },
	{ label: "Pink", value: "pink" },
	{ label: "Orange", value: "orange" },
	{ label: "Brown", value: "brown" },
];

/* ----------------------------------- list ----------------------------------- */

const GAME = ["game"] as const;
const SITE = ["site"] as const;
const LAUNCHER = ["launcher"] as const;

/** The list. Game keys are the names `TitanAPI_GetSetting` uses. */
export const PLAYER_SETTINGS = [
	...rows("general", GAME, [
		flag("thirdPerson", "Third Person", false),
		flag("pyroVision", "Pyrovision", false),
		flag("hideEffects", "Particle Effects", false, {
			description: "Show custom particle effects.",
			inverted: true,
		}),
		flag("hideSprays", "Other Players' Sprays", false, {
			description: "Show sprays and spray items of other players.",
			inverted: true,
		}),
		flag("gravestones", "Gravestones", true, {
			description: "Show the gravestones of other players and their messages.",
		}),
		flag("helpMenu", "Today Feed", true, {
			description: "Show the Today feed when you connect.",
		}),
		flag("snow", "Snow/Fog", true, {
			description: "Only active during Christmas seasonal events.",
			seasonal: true,
		}),
		{
			default: 0,
			description:
				"Your field of view on every server. 0 keeps your game's own, 20 to 130 sets it. In game: !fov <number>.",
			key: "fov" as const,
			label: "Field of View",
			max: 130,
			min: 0,
			step: 5,
			type: "integer" as const,
			unit: "" as const,
		},
		flag("bunnyHop", "Bunny Hop", true, {
			description:
				"Keep your speed when you jump again as you land, on servers with bunny hopping such as Deathrun. In game: !bhop.",
		}),
		flag("respawnEffectUntilDeath", "Respawn Effect Until Death", false, {
			description:
				"Keep your respawn effect on until you die. Off, it shows for 7 seconds after you spawn. Pick the effect in game with !re.",
		}),
		flag("mvmAutoUpgrade", "MvM Auto-Upgrade", true, {
			description:
				"In Mann vs. Machine, your cash buys your class's upgrades for you, from the stock and the Machine Attacks upgrade lists. In game: !autoupgrade.",
			needsStamp: true,
		}),
	]),
	...rows("hud", GAME, [
		flag("targetHud", "Target Hud", true),
		flag("targetHudSpawn", "Target Hud on Spawn", true, {
			description: "Shows your own hud 5 seconds after respawning.",
		}),
		pick("levelHud", "Level Hud", 1, [
			"Off",
			"Level XP Bar",
			"Level XP",
			"XP Bar",
			"XP",
			"Level",
		]),
		pick("levelHudAnimation", "Level Hud Animation", 1, [
			"Static",
			"Basic",
			"Inverse",
			"Matrix",
		]),
		flag("levelHudPercent", "Level Hud Percent", false),
		flag("levelHudTitle", "Level Hud Title", true, {
			description: "Show your rank title after your level.",
		}),
		flag("logo", "Logo", true, {
			description: "Shows the logo bottom-left 5 seconds after respawning.",
		}),
	]),
	...rows("center", GAME, [
		pick("dropXp", "XP", 1, DROPS),
		pick("dropGems", "Gems", 1, DROPS),
		pick("dropLucky", "Lucky Coins", 1, DROPS),
		flag("syncNotifications", "Syncs", true),
		flag("questNotifications", "Contract Progress", true),
		flag("challengeNotifications", "Challenge Progress", true),
		flag("missionProgress", "Mission Progress", true),
		flag("jobProgress", "ConTracker Progress", true),
	]),
	...rows("right", GAME, [
		pick("spectators", "Spectators", 1, ["Off", "List", "Count"]),
		flag("supplyFaucets", "Supply Faucets", true),
		pick("reanimators", "Reanimators", 1, ["Off", "Count", "List"]),
		flag("missionStats", "Mission Progress", true),
		flag("jobStats", "ConTracker Progress", true),
	]),
	...rows("chat", GAME, [
		flag("globalChat", "Global Chat", true),
		flag("hideChat", "Server Chat", false, { inverted: true }),
		flag("botChat", "Bot Chat", true),
		flag("voiceChat", "Voice Commands", true, {
			description: "Show teammates' voice commands in chat.",
		}),
		flag("chatBubbles", "Chat Bubbles", true, {
			description: "Show chat bubbles above other players.",
		}),
		flag("tips", "Tips", true),
		{
			default: 1,
			key: "chatPrefix" as const,
			label: "Chat Prefix",
			options: CHAT_PREFIXES,
			type: "choice" as const,
		},
		flag("shortChatPrefix", "Short Chat Prefixes", false),
	]),
	...rows("notifications", GAME, [
		flag("itemNotifications", "Items", true),
		flag("connectNotifications", "Connects", true),
		flag("unreadNotifications", "Unread Inbox", true),
		flag("roundNotifications", "Round/Wave End Summary", true),
		flag("waveNotifications", "Current Wave", true),
		pick("levelUpNotifications", "Level Up", 1, [
			"Off",
			"Hud & Menu",
			"Menu",
			"Hud",
		]),
		flag("tankNotifications", "Tank Health", true),
		flag("missions", "Missions", true),
	]),
	...rows("items", GAME, [
		pick("loadoutPreset", "Loadout Preset", 0, [..."ABCDEFGH"]),
		flag("autoConvert", "Auto Convert Gems", false, {
			description: "Gem drops are automatically converted to credits.",
		}),
		flag("reloadConsumable", "Reload Consumable", false, {
			description: "Automatically refill your consumable slot.",
		}),
	]),
	...rows("sounds", GAME, [
		flag("mute", "Custom Item Sounds", false, {
			description:
				"Battle Cries, Dispenser Music, REMs. They download in game when you allow custom downloads, or with Titan Launcher.",
			inverted: true,
		}),
		percent("volume", "Volume", 0),
		{
			...percent("radioVolume", "Radio Volume", 10),
			description: "How loud !radio plays.",
		},
		flag("levelUpSounds", "Level Up Sounds", true, {
			description: "Your level-up sound and other players' voice lines.",
		}),
		flag("lootSounds", "Loot Sounds", true, {
			description: "Supply drops, supply chests, fragments and item drops.",
		}),
	]),
	...rows(
		"plus",
		["game", "site"],
		[
			{
				default: "",
				description: "Shown in front of your name in game chat.",
				key: "customTitle" as const,
				label: "Custom Title",
				maxLength: 32,
				type: "text" as const,
			},
			colour("customTitleColor", "Custom Title Colour"),
		],
		"plus"
	),
	...rows(
		"plus",
		SITE,
		[colour("nameColor", "Name Colour", "Your name on the website.")],
		"plus"
	),
	...rows(
		"plus",
		GAME,
		[
			pick("trailType", "Trail", 0, [
				"Disabled",
				"Solid",
				"Thick Outline",
				"Thin Outline",
			]),
			colour("trailColor", "Trail Colour"),
			{ ...colour("targetHudColor", "Target Hud Colour"), alpha: true },
		],
		"plus"
	),
	...rows(
		"look",
		["launcher", "site"],
		[
			{
				// The launcher has light, dark and system: draw `lightsout`,
				// `navy` and `classic` as dark.
				default: "system",
				key: "appearance" as const,
				label: "Appearance",
				options: [
					{ label: "System", value: "system" },
					{ label: "Light", value: "light" },
					{ label: "Dark", value: "dark" },
					{ label: "Lights out", value: "lightsout" },
					{ label: "Navy", value: "navy" },
					{ label: "Classic Titan", value: "classic" },
				],
				type: "choice" as const,
			},
		]
	),
	...rows("look", SITE, [
		{
			default: "grey",
			key: "accent" as const,
			label: "Accent Colour",
			options: colourNames("Titan blue"),
			type: "choice" as const,
		},
		{
			default: "grey",
			key: "navbar" as const,
			label: "Navigation Colour",
			options: colourNames("Default"),
			type: "choice" as const,
		},
		{
			default: 600,
			key: "navbarIntensity" as const,
			label: "Navigation Colour Intensity",
			max: 800,
			min: 100,
			step: 100,
			type: "integer" as const,
			unit: "" as const,
		},
		flag("navbarInverse", "Colour the Navigation Text", false),
		flag("fullWidth", "Full Width", false),
		pick("walletLeather", "Wallet Leather", 0, WALLET_LEATHERS),
	]),
	...rows("privacy", SITE, [
		flag("privateProfile", "Private Profile", false),
		flag("privateInventory", "Private Inventory", false),
	]),
	// What other players see of a staff or contributor role (#1242): profiles,
	// hover cards and names on the site, and the admin rank on the game's target
	// panel. Game chat never shows a level (#1308); Role Icons takes the role
	// icons out of game chat (#1342). The player and staff still
	// see it all; staff tools and moderation logs read the real role. Applied by the API (services/social/
	// badge-choices.ts, services/game/core/chat-icons.ts), so no plugin reads them.
	...rows("badges", SITE, [
		flag("hideRoleIcons", "Role Icons", false, {
			description:
				"Show your role icons before your name in game chat: the staff star, the Titan+ heart and the Contributor diamond. Hidden, your name shows without them.",
			inverted: true,
		}),
		flag("hideContributorLevel", "Contributor Level", false, {
			description:
				"Show your contributor level on your profile. Hidden, others see the Contributor badge without a level. Game chat never shows levels.",
			inverted: true,
		}),
	]),
	...rows(
		"badges",
		SITE,
		[
			flag("hideAdminLevel", "Team level", false, {
				description:
					"Show your Team level and rank on your profile and on the target panel in game. Hidden, others see only the plain staff badge. Game chat never shows levels.",
				inverted: true,
			}),
			flag("undercover", "Undercover", false, {
				description:
					"Play without being recognised: no staff badge on the site, and no staff or contributor icon or admin rank in game. Staff tools still show your role.",
			}),
		],
		"mod"
	),
	...rows("launcher", LAUNCHER, [
		flag("autoUpdateContent", "Auto Update Content", true, {
			description: "Keep Titan content up to date by itself.",
		}),
		{
			default: "",
			description: "Added when the launcher starts TF2.",
			key: "launchOptions" as const,
			label: "Launch Options",
			maxLength: 512,
			type: "text" as const,
		},
	]),
];

type Listed = (typeof PLAYER_SETTINGS)[number];

export type PlayerSettingKey = Listed["key"];

/** A value for every key, as `GET /api/core/player-settings` answers them. */
export type PlayerSettingValues = {
	[D in Listed as D["key"]]: D["default"];
};

/** What a player has when they never chose. */
export const PLAYER_SETTING_DEFAULTS = Object.fromEntries(
	PLAYER_SETTINGS.map((setting) => [setting.key, setting.default])
) as PlayerSettingValues;

/** The settings one surface uses, in list order. */
export const playerSettingsFor = (
	surface: SettingSurface
): (PlayerSetting & { key: PlayerSettingKey })[] =>
	PLAYER_SETTINGS.filter((setting) =>
		(setting.usedBy as readonly SettingSurface[]).includes(surface)
	);

/** `GET /api/core/player-settings`, and the answer of a `PATCH`. */
export interface PlayerSettingsResponse {
	/** Options this player may not pick now, per choice setting. */
	lockedOptions: Partial<Record<PlayerSettingKey, (number | string)[]>>;
	/** Settings this player may not change now (they need Titan+). */
	lockedSettings: PlayerSettingKey[];
	/**
	 * Keys the player chose themselves. A client with a choice of its own from
	 * before accounts had the setting sends it only when the key is not here.
	 */
	saved: PlayerSettingKey[];
	/** When each key was last written (ISO 8601), for keys written since this was kept. */
	updatedAt: Partial<Record<PlayerSettingKey, string>>;
	/** Every key; the default where the player never chose. */
	values: PlayerSettingValues;
}

/** `PATCH /api/core/player-settings` body: only the keys that change, at least one. */
export type PlayerSettingsPatch = Partial<PlayerSettingValues>;
