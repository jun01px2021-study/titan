// Domain contract: players-chat, voting on community votes in game (#117).
// titan-players' `!votes` menu lists the open votes and casts the same ballot
// as the website (one per account). The chat line about open votes reads
// `GET /votes/open` (players-chat.ts).
import { z } from "zod";

import { ObjectIdString, SteamId64 } from "../common";

/** Votes the `!votes` menu lists; its last row opens the whole board. */
export const PLAYER_VOTES_MAX = 50;

/** `GET /players/:id/votes`: the open votes, featured first, then the newest. */
export const PlayerVotesResponse = z.object({
	items: z
		.array(
			z.object({
				/** Staff put it at the top of the board. */
				featured: z.boolean(),
				id: z.string(),
				title: z.string().max(128),
				/** The player's account has voted. */
				voted: z.boolean(),
			})
		)
		.max(PLAYER_VOTES_MAX),
});
export type PlayerVotesResponse = z.infer<typeof PlayerVotesResponse>;

/** `GET /players/:id/votes/:voteId`: one vote as the player may see it. */
export const PlayerVoteResponse = z.object({
	id: z.string(),
	/** It has a text or a picture that only its page shows. */
	more: z.boolean(),
	/** One ballot may name several options. */
	multiple: z.boolean(),
	/** Ballots are taken now. */
	open: z.boolean(),
	options: z.array(
		z.object({
			id: z.string(),
			/** The player voted for it. */
			mine: z.boolean(),
			/** Share of the votes, 0 to 100; 0 while `results` is false. */
			percent: z.number().int().min(0).max(100),
			text: z.string().max(200),
		})
	),
	/** The percents are real: hidden until the player voted or the vote ended. */
	results: z.boolean(),
	title: z.string().max(200),
	voted: z.boolean(),
	/** Players who voted. */
	voters: z.number().int().min(0),
});
export type PlayerVoteResponse = z.infer<typeof PlayerVoteResponse>;

/** `POST /vote-ballot`: the one ballot of the player's account on a vote. */
export const VoteBallotBody = z.object({
	optionIds: z.array(ObjectIdString).min(1).max(100),
	steamId: SteamId64,
	voteId: ObjectIdString,
});
export type VoteBallotBody = z.infer<typeof VoteBallotBody>;

export const VoteBallotResponse = z.object({
	/** Credits the ballot paid, in cents; 0 for a vote without a payout. */
	payout: z.number().int().min(0),
	/** The vote after the ballot, with its results. */
	vote: PlayerVoteResponse,
});
export type VoteBallotResponse = z.infer<typeof VoteBallotResponse>;
