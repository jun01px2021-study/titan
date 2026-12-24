// Game domain router: community votes in game (#117), part of the players-chat
// domain and mounted like it by ../index.ts.
//
//   GET  /players/:id/votes            the open votes, for the `!votes` menu
//   GET  /players/:id/votes/:voteId    one vote with its options
//   POST /vote-ballot                  {steamId, voteId, optionIds}: vote
//
// The player must be on the calling server, and the account that votes is the
// one of that SteamID. A ballot can pay credits, so it needs `value`.

import {
	ObjectIdString,
	PlayerVoteResponse,
	PlayerVotesResponse,
	SteamId64,
	VoteBallotBody,
	VoteBallotResponse,
} from "@hype/game-contract";
import { Hono } from "hono";
import { z } from "zod";

import { validate } from "../../../lib/http";
import { describe } from "../../../lib/route-meta";
import {
	castPlayerVote,
	playerVote,
	playerVotes,
} from "../../../services/game/players-chat/votes-menu";
import { type GameEnv, perServerLimit, requireCapability } from "../auth";
import { privatePlayer } from "../private-reads";

export const votesGameRoutes = new Hono<GameEnv>()
	.get(
		"/players/:steamId64/votes",
		describe({
			description:
				"The community votes that are open now, featured first, then the newest, and whether the player has voted on each. For the `!votes` menu. The player must be on the calling server.",
			response: PlayerVotesResponse,
			summary: "Open community votes for a player",
			tags: ["game"],
		}),
		perServerLimit("game.votes", 600),
		validate("param", z.object({ steamId64: SteamId64 })),
		async (c) => {
			const { userId } = await privatePlayer(c, c.req.valid("param").steamId64);
			return c.json(await playerVotes(userId));
		}
	)
	.get(
		"/players/:steamId64/votes/:voteId",
		describe({
			description:
				"One community vote with its options. `results` is false, and every `percent` 0, until the player has voted or the vote ended, as on the website. `more`: the vote has a text or a picture that only its page shows. The player must be on the calling server.",
			errors: [{ code: "NOT_FOUND", status: 404 }],
			response: PlayerVoteResponse,
			summary: "One community vote for a player",
			tags: ["game"],
		}),
		perServerLimit("game.votes", 600),
		validate(
			"param",
			z.object({ steamId64: SteamId64, voteId: ObjectIdString })
		),
		async (c) => {
			const { steamId64, voteId } = c.req.valid("param");
			const { userId } = await privatePlayer(c, steamId64);
			return c.json(await playerVote({ steamId: steamId64, userId }, voteId));
		}
	)
	.post(
		"/vote-ballot",
		describe({
			description:
				"Casts the player's ballot on a community vote: the same ballot as on the website, one per account, and it cannot be changed. A vote without `multiple` counts only the first option. `payout` is what the ballot paid, in cents. The player must be on the calling server.",
			errors: [
				{ code: "FORBIDDEN", status: 403 },
				{ code: "NOT_FOUND", status: 404 },
				{ code: "INVALID_OPTION", status: 400 },
				{ code: "ALREADY_VOTED", status: 409 },
				{ code: "VOTE_CLOSED", status: 409 },
			],
			response: VoteBallotResponse,
			summary: "Vote on a community vote in game",
			tags: ["game"],
		}),
		requireCapability("value"),
		perServerLimit("game.votes.ballot", 120),
		validate("json", VoteBallotBody),
		async (c) => {
			const { optionIds, steamId, voteId } = c.req.valid("json");
			const { userId } = await privatePlayer(c, steamId);
			return c.json(
				await castPlayerVote({ steamId, userId }, voteId, optionIds)
			);
		}
	);
