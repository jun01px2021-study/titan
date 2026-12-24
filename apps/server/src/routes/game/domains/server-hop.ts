// Game routes of the server hop (server-admin domain, docs/game/ARCHITECTURE.md
// §15.2), mounted by ./server-admin.ts behind the Bearer server-token middleware.
//
//   GET /servers/hop                               hop list for the calling server (ETag/304)
//   GET /servers/hop/:id/players                   who plays on one of those servers (#1978)
//   GET /players/:steamId64/favorite-servers       website favourites of a present player
//   POST /players/:steamId64/auto-seed             where an AFK player should go (#1691)
//   POST /players/:steamId64/auto-seed/stop        the player is back or said no
//
// Feeds titan-hop (`!hop`, `!servers`, `!serverhop` and the chat advert). The
// plugin keeps one shared copy and refreshes it at most every
// HOP_REFRESH_SECONDS, so 120 lists per minute and server is generous.
import { ProfileModel } from "@hype/db";
import {
	AutoSeedAskBody,
	AutoSeedAskResponse,
	AutoSeedStopBody,
	AutoSeedStopResponse,
	FavoriteServersResponse,
	HopPlayersResponse,
	ObjectIdString,
	ServerHopResponse,
	SteamId64,
} from "@hype/game-contract";
import { Hono } from "hono";
import { z } from "zod";

import { HttpError, validate } from "../../../lib/http";
import { describe } from "../../../lib/route-meta";
import {
	presentOnServer,
	privateReadsAllowed,
} from "../../../services/game/core/presence";
import {
	favoriteServerIds,
	serverHopList,
} from "../../../services/game/server-admin/hop";
import { hopPlayers } from "../../../services/game/server-admin/hop-players";
import {
	type NextAutoSeed,
	nextAutoSeed,
	stopAutoSeed,
} from "../../../services/servers/auto-seed/service";
import { type GameEnv, gameServer, perServerLimit } from "../auth";
import { jsonWithEtag } from "../etag";

const steamIdParam = z.object({ steamId64: SteamId64 });

/** A player's account data is only for the server they are on, when it may read any. */
async function assertPresent(
	server: ReturnType<typeof gameServer>,
	steamId64: string
): Promise<void> {
	if (!privateReadsAllowed(server)) {
		throw new HttpError(
			403,
			"FORBIDDEN_CAPABILITY",
			"This server may not read private player data."
		);
	}
	const present = await presentOnServer(server._id, [steamId64], new Date());
	if (!present.has(steamId64)) {
		throw new HttpError(403, "NOT_PRESENT", "Player is not on this server");
	}
}

/** The public answer in the plugin's words. */
function toPlugin({
	address,
	answer,
	arrived,
}: NextAutoSeed): AutoSeedAskResponse {
	const wait = Date.parse(answer.checkAgainAt) - Date.now();
	return {
		action: answer.action,
		activePlayers: answer.boost?.activePlayers ?? 0,
		address: address ?? "",
		arrived,
		boostEndsAt: answer.boost?.endsAtPlayers ?? 0,
		boostPercent: answer.boost?.percent ?? 0,
		boostXpLeft: answer.boost?.xpLeftToday ?? 0,
		checkInSeconds: Math.max(0, Math.round(wait / 1000)),
		name: answer.server?.name ?? "",
		reason: answer.reason,
	};
}

const NO_ACCOUNT: AutoSeedAskResponse = {
	action: "none",
	activePlayers: 0,
	address: "",
	arrived: false,
	boostEndsAt: 0,
	boostPercent: 0,
	boostXpLeft: 0,
	checkInSeconds: 300,
	name: "",
	reason: "off",
};

export const serverHopGameRoutes = new Hono<GameEnv>()
	.get(
		"/servers/hop",
		describe({
			response: ServerHopResponse,
			summary: "Server hop list with the caller marked (ETag/304)",
		}),
		perServerLimit("game.server.hop", 120),
		async (c) =>
			jsonWithEtag(
				c,
				ServerHopResponse.parse(await serverHopList(String(gameServer(c)._id)))
			)
	)
	.get(
		"/servers/hop/:id/players",
		describe({
			errors: [{ code: "SERVER_NOT_FOUND", status: 404 }],
			response: HopPlayersResponse,
			summary: "Who plays on a listed server, highest level first",
		}),
		perServerLimit("game.server.hopPlayers", 240),
		validate("param", z.object({ id: ObjectIdString })),
		async (c) => {
			const answer = await hopPlayers(c.req.valid("param").id);
			if (!answer) {
				throw new HttpError(
					404,
					"SERVER_NOT_FOUND",
					"This server is not listed or not up"
				);
			}
			return c.json(HopPlayersResponse.parse(answer));
		}
	)
	.get(
		"/players/:steamId64/favorite-servers",
		describe({
			response: FavoriteServersResponse,
			summary: "Favourite servers of a player present on this server",
		}),
		perServerLimit("game.server.favorites", 240),
		validate("param", steamIdParam),
		async (c) => {
			const { steamId64 } = c.req.valid("param");
			await assertPresent(gameServer(c), steamId64);
			return c.json(
				FavoriteServersResponse.parse({
					serverIds: await favoriteServerIds(steamId64),
				})
			);
		}
	)
	.post(
		"/players/:steamId64/auto-seed",
		describe({
			response: AutoSeedAskResponse,
			summary: "Where an AFK player with Auto seed on should go",
		}),
		perServerLimit("game.server.autoSeed", 240),
		validate("param", steamIdParam),
		validate("json", AutoSeedAskBody),
		async (c) => {
			const { steamId64 } = c.req.valid("param");
			const { canMove, regions, roundRunning } = c.req.valid("json");
			const server = gameServer(c);
			await assertPresent(server, steamId64);
			const profile = await ProfileModel.findOne({ steamId: steamId64 })
				.select({ "gameSettings.autoSeed": 1, userId: 1 })
				.lean();
			// Off is the default: no account is moved that did not ask for it.
			if (!(profile?.userId && profile.gameSettings?.autoSeed)) {
				return c.json(NO_ACCOUNT);
			}
			const next = await nextAutoSeed({
				canMove,
				current: String(server._id),
				pings: {},
				regions,
				roundRunning,
				source: "game",
				userId: profile.userId,
			});
			return c.json(AutoSeedAskResponse.parse(toPlugin(next)));
		}
	)
	.post(
		"/players/:steamId64/auto-seed/stop",
		describe({
			response: AutoSeedStopResponse,
			summary: "End Auto seed for a player who is back or said no",
		}),
		perServerLimit("game.server.autoSeed", 240),
		validate("param", steamIdParam),
		validate("json", AutoSeedStopBody),
		async (c) => {
			const { steamId64 } = c.req.valid("param");
			const server = gameServer(c);
			await assertPresent(server, steamId64);
			const profile = await ProfileModel.findOne({ steamId: steamId64 })
				.select({ userId: 1 })
				.lean();
			if (profile?.userId) {
				await stopAutoSeed(profile.userId, "game", String(server._id));
			}
			return c.json({ ok: true as const });
		}
	);
