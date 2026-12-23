// Shared by the moderation route suites: the moderators' requests and the
// reads that check their effect, all over HTTP.
import type { Listing } from "@hype/contracts/tf2-trading/listing";
import type { ReportPage } from "@hype/contracts/tf2-trading/moderation";

import { call, ok, postPath, type SessionUser } from "./kit";

export const UNKNOWN_ID = "0123456789abcdef01234567";

export const setVisibility = (
	user: SessionUser | null,
	id: string,
	body: unknown = { hidden: true, reason: "Spam" }
) => call("PUT", `/moderation/posts/${id}/visibility`, user, { body });

/** The queue (100 rows) as `moderator` reads it, narrowed to one reporter's reports. */
export async function reportsBy(
	moderator: SessionUser,
	reporter: SessionUser,
	query = ""
): Promise<ReportPage["items"]> {
	const res = await call(
		"GET",
		`/moderation/reports?limit=100${query}`,
		moderator
	);
	const page = await ok<ReportPage>(res);
	return page.items.filter((report) => report.reporterId === reporter.id);
}

export const listingOf = async (
	post: { id: string },
	reader: SessionUser | null = null
): Promise<Listing> => ok<Listing>(await call("GET", postPath(post), reader));
