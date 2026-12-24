// The updates the games show (#1962). Not in servers/game.ts: that file is also
// read by scripts that run without the server's settings, and these need the
// site's address.

import { updatePath } from "@hype/contracts/updates-limits";
import { type mongoose, UpdateEntryModel } from "@hype/db";

import { absoluteSiteUrl } from "../../lib/site";
import { inGameNow, webLink } from "./places";

type ObjectId = mongoose.Types.ObjectId;

/** An update as the games show it. */
export interface ActiveNews {
	_id: ObjectId;
	body: string;
	endsAt: Date;
	link: string;
	startsAt: Date;
	title: string;
}

/**
 * Where an update leads from the game: its link, else its own page. The link of
 * a GitHub entry is the full notes for developers, so that one opens its page.
 */
export const newsLink = (row: {
	link?: string | null;
	slug: string;
	source: { kind: string };
}): string =>
	(row.source.kind === "github" ? null : webLink(row.link)) ??
	absoluteSiteUrl(updatePath(row.slug));

/**
 * The updates that show in game right now, newest first (#1962), each with the
 * activity post that carries its likes.
 */
export async function activeUpdates(
	now = new Date()
): Promise<{ feedPostId?: ObjectId | null; news: ActiveNews }[]> {
	const rows = await UpdateEntryModel.find(inGameNow(now))
		.sort({ "game.startsAt": -1, _id: -1 })
		.select("feedPostId game link slug source.kind summary title")
		.lean();
	return rows.flatMap((row) =>
		row.game
			? [
					{
						feedPostId: row.feedPostId,
						news: {
							_id: row._id,
							body: row.summary === row.title ? "" : row.summary,
							endsAt: row.game.endsAt,
							link: newsLink(row),
							startsAt: row.game.startsAt,
							title: row.title,
						},
					},
				]
			: []
	);
}

export const activeNews = async (now = new Date()): Promise<ActiveNews[]> =>
	(await activeUpdates(now)).map(({ news }) => news);
