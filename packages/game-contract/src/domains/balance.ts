// Domain contract: balance, the weapon lists players and staff change on
// titan.tf (titantf/titan#1706).
//
//   GET  /balance/:list          the list as it is now (ETag/304)
//   POST /balance/:list/loaded   the version the server put in use
//
// A server asks once a map, keeps the answer on disk and puts it over its
// config file. Without an answer it uses the copy on disk, then the file.
import { z } from "zod";

/** The lists a server can ask for: configs/x1000.default.txt is `x1000`. */
export const BALANCE_GAME_LISTS = ["x1000"] as const;

export const BalanceListParam = z.object({ list: z.enum(BALANCE_GAME_LISTS) });

const BalanceVersionNumber = z.number().int().min(0).max(2_147_483_647);

/** `value` is a plain number, at most seven characters. */
export const BalanceGameAttribute = z.object({
	name: z.string().min(1).max(63),
	value: z.string().min(1).max(7),
});

export const BalanceGameWeapon = z.object({
	attributes: z.array(BalanceGameAttribute),
	/** Item definition indexes and weapon classes that get these attributes. */
	keys: z.array(z.string().min(1).max(63)),
});

/**
 * `GET /balance/:list` (server token, ETag/304). `version` 0: nobody changed
 * the list, `weapons` is empty and the config file is right. From 1 up it has
 * every weapon of the list. `changed`: names of the weapons that differ from
 * the version this server reported last, for its chat line; empty when it
 * runs this version already or never reported one.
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
