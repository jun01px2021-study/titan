// Domain contract: the in-game menus of website pages (titantf/titan#1954).
// The website builds every screen (text and rows) and runs every action with
// its own rules; titan-players/player_menus.sp only draws them. One pair of
// routes serves all of them, so a new menu needs a provider in
// apps/server/src/services/game/player-menus and one row in the plugin.
import { z } from "zod";

import { SteamId64 } from "../common";

/** The menus titan-players can ask for (`g_PlayerMenus` in player_menus.sp). */
export const PLAYER_MENUS = [
	"achievements",
	"advent",
	"bank",
	"calendar",
	"cards",
	"collection",
	"crafting",
	"dailies",
	"drops",
	"giveaways",
	"lottery",
	"maps",
	"market",
	"promo",
	"referral",
	"rules",
	"santa",
	"supply",
	"support",
	"weaponvotes",
	"winrun",
] as const;
export const PlayerMenuName = z.enum(PLAYER_MENUS);
export type PlayerMenuName = z.infer<typeof PlayerMenuName>;

/** Rows of one screen. */
export const PLAYER_MENU_ROWS_MAX = 60;
/** A page of a menu: "" is its first page, "find:<text>" what the player typed after the command. */
export const PlayerMenuPage = z.string().max(63);

export const PlayerMenuRow = z.object({
	/** On the confirm screen of an `act` row (empty: it runs at once); what to type for a `say` row. */
	confirm: z.string().max(220),
	/** An empty line under the row. */
	gap: z.boolean(),
	/** `page`: the page. `act`, `say`: the action. `site`: the address. `cmd`: the command without "sm_". */
	id: z.string().max(63),
	/**
	 * `page` opens another page, `act` does something, `say` does something with
	 * the next chat line, `site` opens the website, `cmd` runs a command that has
	 * a menu, `info` only shows its text.
	 */
	kind: z.enum(["act", "cmd", "info", "page", "say", "site"]),
	/** Shown, but it can not be picked. */
	off: z.boolean(),
	text: z.string().max(64),
	/** The row that says yes on the confirm screen. */
	yes: z.string().max(32),
});
export type PlayerMenuRow = z.infer<typeof PlayerMenuRow>;

export const PlayerMenuScreen = z.object({
	/** The page this is: another one than asked for when that is gone. */
	page: PlayerMenuPage,
	rows: z.array(PlayerMenuRow).max(PLAYER_MENU_ROWS_MAX),
	/** Address behind the last row, "Open on the website"; empty for none. */
	site: z.string().max(63),
	/** Above the rows; an empty line splits its parts. The plugin wraps it. */
	text: z.string().max(450),
	title: z.string().max(64),
});
export type PlayerMenuScreen = z.infer<typeof PlayerMenuScreen>;

/** `GET /players/:id/menus/:menu?page=`. */
export const PlayerMenuQuery = z.object({
	page: PlayerMenuPage.optional().default(""),
});

/** `POST /player-menu`: the row a player picked. */
export const PlayerMenuActBody = z.object({
	action: z.string().min(1).max(63),
	/** One UUID per confirm: the same one never acts twice. */
	key: z.uuid(),
	menu: PlayerMenuName,
	/** The page the row was on. */
	page: PlayerMenuPage,
	steamId: SteamId64,
	/** What the player typed in chat, for a `say` row. */
	text: z.string().max(255).optional().default(""),
});
export type PlayerMenuActBody = z.infer<typeof PlayerMenuActBody>;

export const PlayerMenuActResponse = z.object({
	/** One chat line about what happened. */
	message: z.string().max(200),
	/** What to show now. */
	screen: PlayerMenuScreen,
});
export type PlayerMenuActResponse = z.infer<typeof PlayerMenuActResponse>;
