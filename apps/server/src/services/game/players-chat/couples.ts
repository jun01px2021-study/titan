// Built-in weddings (#764), the game's reads: GET /couples/top (the
// `!couples` menu, in the website board's order) and GET
// /players/:id/couple (the player's couple and open proposals for
// `!proposals`, `!divorce` and the couple tracking). Mongo `Marriage` and
// `MarriageProposal` are the only source (services/chat/couples.ts reads the
// same rows for /couples and the profile couple card).
import {
	MarriageModel,
	MarriageProposalModel,
	ProfileModel,
} from "@hype/db";
import type {
	CouplesTopResponse,
	PlayerCoupleResponse,
} from "@hype/game-contract";

import {
	COUPLE_ORDERS,
	type MarriageRow,
	rankOnBoard,
} from "../../chat/couples";
import { LIST_SEARCH_MAX_TIME_MS } from "../../core/list-search";
import { stripGameMarkup } from "./util";

/** The game's `!couples` menu (#764): the board order, `size` a page. */
export async function topCouples(
	page: number,
	size: number
): Promise<CouplesTopResponse> {
	const rows = await MarriageModel.find({})
		.sort(COUPLE_ORDERS.rank)
		.skip(page * size)
		.limit(size + 1)
		.maxTimeMS(LIST_SEARCH_MAX_TIME_MS)
		.lean<MarriageRow[]>();
	const shown = rows.slice(0, size);
	const names = await gameNames(
		shown.flatMap((r) => [r.sourceSteamId, r.targetSteamId])
	);
	return {
		hasMore: rows.length > size,
		items: shown.map((r, i) => ({
			partners: [
				{ name: names(r.sourceSteamId), steamId: r.sourceSteamId },
				{ name: names(r.targetSteamId), steamId: r.targetSteamId },
			],
			rank: page * size + i + 1,
			score: r.score,
			seconds: Math.floor(r.seconds ?? 0),
			since: Math.floor(r.since.getTime() / 1000),
		})),
	};
}

/** Most incoming proposals the game's `!proposals` menu lists. */
const INCOMING_MAX = 10;

/** The game's view of a player (#764): their couple and open proposals. */
export async function playerCouple(
	steamId: string
): Promise<PlayerCoupleResponse> {
	const [row, incoming, outgoing] = await Promise.all([
		MarriageModel.findOne({
			$or: [{ sourceSteamId: steamId }, { targetSteamId: steamId }],
		}).lean<MarriageRow>(),
		MarriageProposalModel.find(
			{ targetSteamId: steamId },
			{ sourceSteamId: 1 }
		)
			.sort({ createdAt: -1 })
			.limit(INCOMING_MAX)
			.lean<{ sourceSteamId: string }[]>(),
		MarriageProposalModel.findOne(
			{ sourceSteamId: steamId },
			{ targetSteamId: 1 }
		).lean<{ targetSteamId: string }>(),
	]);
	const partnerId =
		row &&
		(row.sourceSteamId === steamId ? row.targetSteamId : row.sourceSteamId);
	const names = await gameNames([
		...(partnerId ? [partnerId] : []),
		...incoming.map((p) => p.sourceSteamId),
		...(outgoing ? [outgoing.targetSteamId] : []),
	]);
	const partner = (id: string) => ({ name: names(id), steamId: id });
	return {
		couple:
			row && partnerId
				? {
						partner: partner(partnerId),
						rank: await rankOnBoard(row),
						score: row.score,
						seconds: Math.floor(row.seconds ?? 0),
						since: Math.floor(row.since.getTime() / 1000),
					}
				: null,
		incoming: incoming.map((p) => partner(p.sourceSteamId)),
		outgoing: outgoing ? partner(outgoing.targetSteamId) : null,
	};
}

/** Plain profile names for the game (markup stripped; the SteamID when unnamed). */
async function gameNames(steamIds: string[]): Promise<(id: string) => string> {
	const profiles = await ProfileModel.find(
		{ steamId: { $in: [...new Set(steamIds)] } },
		{ _id: 0, name: 1, steamId: 1 }
	).lean<{ name?: string; steamId: string }[]>();
	const byId = new Map(profiles.map((p) => [p.steamId, p.name ?? ""]));
	return (id) => stripGameMarkup(byId.get(id) || id, 64);
}
