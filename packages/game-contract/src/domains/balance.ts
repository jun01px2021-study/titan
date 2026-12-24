// Domain contract: balance, the weapon lists and the subtitles players and
// staff change on titan.tf (titantf/titan#1706).
//
//   GET  /balance/:list?over=    the list as it is now (ETag/304)
//   POST /balance/:list/loaded   the version the server put in use
//
// A server asks once a map for each list it uses, keeps the answer on disk and puts it over its
// config file. Without an answer it uses the copy on disk, then the file.
import { z } from "zod";

/**
 * The lists a server can ask for. An x1000 server uses `x1000`, on normal
 * maps with `x1000-pvp` on top, on Mann vs. Machine maps with `x1000-mvm`; Freak Fortress maps use `x10` with
 * `ff2` on top. A weapon in the list on top does not use the one below.
 * `ma-bans` is what nobody can use on Machine Attacks maps, `ma-subtitles` the
 * lines those maps show.
 */
export const BALANCE_GAME_LISTS = [
	"x1000-pvp",
	"x1000",
	"x1000-mvm",
	"x10",
	"ff2",
	"ma-bans",
	"ma-subtitles",
] as const;

export const BalanceListParam = z.object({ list: z.enum(BALANCE_GAME_LISTS) });

/** `over`: the list on top this map; `changed` leaves out what it replaces. */
export const BalanceListQuery = z.object({
	over: z.enum(BALANCE_GAME_LISTS).optional(),
});

const BalanceVersionNumber = z.number().int().min(0).max(2_147_483_647);

/** `value` is a plain number, at most seven characters. */
export const BalanceGameAttribute = z.object({
	name: z.string().min(1).max(63),
	value: z.string().min(1).max(7),
});

export const BalanceGameWeapon = z.object({
	attributes: z.array(BalanceGameAttribute),
	/**
	 * Item definition indexes and weapon classes that get these attributes. In
	 * `ma-subtitles` one: the map, "/" and the line's name in the map's file.
	 */
	keys: z.array(z.string().min(1).max(63)),
	/** Only in `ma-bans`: how players know it. */
	name: z.string().min(1).max(63).optional(),
	/** Only in `ma-bans`: why it is banned, one line of at most 191 bytes. */
	reason: z.string().max(191).optional(),
	/** Only in `ma-subtitles`: the new text, a line break as the characters `\n`. */
	text: z.string().max(255).optional(),
});

/**
 * `GET /balance/:list` (server token, ETag/304). `version` 0: nobody changed
 * the list, `weapons` is empty and the config file is right. From 1 up it has
 * every weapon of the list. `changed`: names of the weapons that differ from
 * the version this server reported last, for its chat line; empty when it
 * runs this version already or never reported one. `ma-bans` has the banned
 * weapons alone, at version 0 too: attribute `banned`, `name` and `reason`. `ma-subtitles` has the
 * lines that differ from the maps' files, of every map, and nothing else.
 */
export const BalanceListResponse = z.object({
	changed: z.array(z.string()),
	list: z.enum(BALANCE_GAME_LISTS),
	version: BalanceVersionNumber,
	weapons: z.array(BalanceGameWeapon),
});
export type BalanceListResponse = z.infer<typeof BalanceListResponse>;

/** `POST /balance/:list/loaded` (server token), after the list is in use. */
export const BalanceLoadedBody = z.object({ version: BalanceVersionNumber });
export type BalanceLoadedBody = z.infer<typeof BalanceLoadedBody>;

export const BalanceLoadedResponse = z.object({ ok: z.literal(true) });
