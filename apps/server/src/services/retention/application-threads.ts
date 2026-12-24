// Where the conversation of a staff application is (#1629), for its retention
// rule (./application-rule) and its decision (./application-decision).
//
// It is the application thread; an old support ticket only counts while no
// thread was copied from it. Once there is one, the ticket is a stale copy
// that says nothing, and it is deleted along: no ticket rule deletes a ticket
// of an application.
import type { mongoose } from "@hype/db";

import { CASE_STORES, type CaseStore } from "../support/cases";
import type { Filter } from "./rule";
import { TICKET_TEXT_PROJECTION, type TicketRow } from "./ticket-parts";

type Id = mongoose.Types.ObjectId;

/** Where a conversation can be: its own collection first, then the old tickets. */
export const APPLICATION_STORES: readonly CaseStore[] = [
	CASE_STORES.application,
	CASE_STORES.ticket,
];

export interface ThreadRow extends TicketRow {
	status?: unknown;
}

/**
 * The conversations of `ids` that match `filter`, by store. The copy of one
 * decides for it: its old ticket is only asked when there is no copy.
 */
export async function matchingThreads(
	ids: readonly Id[],
	filter: Filter,
	session?: mongoose.mongo.ClientSession
): Promise<{ rows: ThreadRow[]; store: CaseStore }[]> {
	const options = session ? { session } : {};
	const found: { rows: ThreadRow[]; store: CaseStore }[] = [];
	let left = [...ids];
	for (const store of APPLICATION_STORES) {
		const { collection } = store.records;
		// biome-ignore lint/performance/noAwaitInLoops: the second store is asked for what the first does not have
		const rows = (await collection
			.find(
				{ $and: [{ _id: { $in: left } }, filter] },
				{ projection: { ...TICKET_TEXT_PROJECTION, status: 1 }, ...options }
			)
			.toArray()) as unknown as ThreadRow[];
		found.push({ rows, store });
		const here = await collection
			.find({ _id: { $in: left } }, { projection: { _id: 1 }, ...options })
			.toArray();
		const known = new Set(here.map((row) => String(row._id)));
		left = left.filter((id) => !known.has(String(id)));
	}
	return found;
}
