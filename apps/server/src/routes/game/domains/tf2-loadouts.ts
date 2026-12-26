// Game domain router: the TF2 loadouts players wear on Titan's servers
// (#1726), part of the items domain and mounted like it by ../index.ts.
//
//   GET  /players/:id/tf2-loadouts          the active loadout of each class
//   GET  /players/:id/tf2-loadouts/saved    ?classType: the `!loadout` list
//   POST /tf2-loadout                       {steamId, classType, slug|null}: pick one
//
// They are looks only and free, so picking one needs no capability. Private
// reads: the player must be on the calling server.

import { weaponClassOf } from "@hype/contracts/weapon-loadout";
import {
	SteamId64,
	Tf2LoadoutBody,
	Tf2LoadoutsResponse,
	Tf2SavedLoadoutsQuery,
	Tf2SavedLoadoutsResponse,
} from "@hype/game-contract";
import { Hono } from "hono";
import { z } from "zod";

import { HttpError, validate } from "../../../lib/http";
import { describe } from "../../../lib/route-meta";
import {
	gameTf2Loadouts,
	savedTf2Loadouts,
} from "../../../services/game/items/tf2-loadouts";
import {
	classOf,
	clearLoadout,
	wearLoadout,
} from "../../../services/tf2/creations/active";
import { loadoutService } from "../../../services/tf2/creations/kinds";
import { type GameEnv, perServerLimit } from "../auth";
import { privatePlayer } from "../private-reads";

const steamParam = z.object({ steamId64: SteamId64 });

export const tf2LoadoutsGameRoutes = new Hono<GameEnv>()
	.get(
		"/players/:steamId64/tf2-loadouts",
		describe({
			description:
				"The TF2 loadout the player wears on each class in their active loadout preset, looks only. Every item has every field: 0 or false is none, for `quality` and `style` -1. `counters` are what a Strange item counts by itself, the main one first: Buildings Sapped (24) on a Sapper, Kills (0) on most weapons; that one gives its rank. `kills` is a Strange weapon's count. `parts` are its Strange Parts: what each counts, by TF2's number (39 is Robots Destroyed), and how many so far. `keptWeapon` marks a slot where a kept MvM weapon wins. `place` is the number of a taunt's slot, 1 to 8, and 0 for the rest. `titanTaunt` names a Titan taunt; its `defindex` is then the Kazotsky Kick, for a server that can't show it. `random` are the slots that get another item at every spawn: the game picks one of their `items`, or with `everything` also a plain item by its number in `pools`; `normal` is the place in `items` of the item to give when nothing fits, -1 for the player's own. `enabled` false: loadouts are off on every server, give nothing. Read it again when the `loadout` section changes. The player must be on the calling server.",
			response: Tf2LoadoutsResponse,
			summary: "TF2 loadouts the player wears",
			tags: ["game"],
		}),
		perServerLimit("game.tf2-loadouts", 600),
		validate("param", steamParam),
		async (c) => {
			const player = await privatePlayer(c, c.req.valid("param").steamId64);
			return c.json(await gameTf2Loadouts(player.userId, player.preset));
		}
	)
	.get(
		"/players/:steamId64/tf2-loadouts/saved",
		describe({
			description:
				"The player's own saved loadouts of one class (`classType`, TF2's class number), last edited first, for the `!loadout` menu. The player must be on the calling server.",
			response: Tf2SavedLoadoutsResponse,
			summary: "Saved TF2 loadouts of one class",
			tags: ["game"],
		}),
		perServerLimit("game.tf2-loadouts.saved", 600),
		validate("param", steamParam),
		validate("query", Tf2SavedLoadoutsQuery),
		async (c) => {
			const player = await privatePlayer(c, c.req.valid("param").steamId64);
			return c.json(
				await savedTf2Loadouts(
					player.userId,
					c.req.valid("query").classType,
					player.preset
				)
			);
		}
	)
	.post(
		"/tf2-loadout",
		describe({
			description:
				"Wears one of the player's own saved loadouts on its class in their active loadout preset, or with `slug` null their own Steam items again. Answers what `GET /players/:id/tf2-loadouts` does. The player must be on the calling server.",
			errors: [
				{ code: "NOT_FOUND", status: 404 },
				{ code: "FORBIDDEN", status: 403 },
				{ code: "WRONG_CLASS", status: 409 },
			],
			response: Tf2LoadoutsResponse,
			summary: "Pick the TF2 loadout of a class",
			tags: ["game"],
		}),
		perServerLimit("game.tf2-loadouts.pick", 120),
		validate("json", Tf2LoadoutBody),
		async (c) => {
			const { classType, slug, steamId } = c.req.valid("json");
			const { preset, userId } = await privatePlayer(c, steamId);
			const tfClass = weaponClassOf(classType)?.id;
			if (slug === null) {
				if (tfClass) {
					await clearLoadout(userId, tfClass, preset);
				}
			} else {
				const record = await loadoutService().loadOwned(slug, String(userId));
				if (classOf(record) !== tfClass) {
					throw new HttpError(
						409,
						"WRONG_CLASS",
						"This loadout is for another class."
					);
				}
				await wearLoadout(record, preset);
			}
			return c.json(await gameTf2Loadouts(userId, preset));
		}
	);
