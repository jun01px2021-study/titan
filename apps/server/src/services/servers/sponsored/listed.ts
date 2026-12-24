// The live sponsor of each listed server, as the same player reference the
// feed shows (picture, name colour and style, level, title), for the public
// server list, the server page and the sponsor's profile (titantf/titan#956,
// #1169). The rule matches `findServerSponsor` in ./lookup.ts, in three
// batched reads.
import { SponsoredServerModel } from "@hype/db";
import type { Types } from "mongoose";

import {
	type AuthorSummary,
	loadAuthors,
	unknownAuthor,
} from "../../social/authors";
import { liveSponsorRows } from "./live-rows";

/**
 * A server's sponsor as the public server list shows it: the feed's author
 * card. `name` is "" when the player set none (the list shows the SteamID).
 */
export type ListedSponsor = AuthorSummary;

/**
 * Live sponsors of `serverIds`, keyed by GameServer id string. An order row
 * lasts while its order is active, an adopted row until its paid time is
 * over. The legacy order-IP fallback of `findServerSponsor` is left out: the
 * sync job gives every order a row.
 */
export async function listedServerSponsors(
	serverIds: readonly (Types.ObjectId | string)[],
	now = Date.now()
): Promise<Map<string, ListedSponsor>> {
	const out = new Map<string, ListedSponsor>();
	if (serverIds.length === 0) {
		return out;
	}
	const rows = await SponsoredServerModel.find({
		active: true,
		gameServerId: { $in: serverIds },
	})
		.select({
			gameServerId: 1,
			orderId: 1,
			paidUntil: 1,
			source: 1,
			steamId: 1,
			userId: 1,
		})
		.lean();
	const live = await liveSponsorRows(rows, now);
	const authors = await loadAuthors(live.map((row) => row.userId));
	for (const row of live) {
		const author = authors.get(String(row.userId));
		out.set(
			String(row.gameServerId),
			author
				? { ...author, steamId: row.steamId || author.steamId }
				: {
						...unknownAuthor(String(row.userId)),
						name: "",
						steamId: row.steamId,
					}
		);
	}
	return out;
}
