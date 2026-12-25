// The admin page a number opens at when its record is not in the ticket queues
// any more (#1363, #1629), so an old /admin/support/tickets/<n> link still
// leads there. A bug report, a report, a Titanium request, a server order and
// the conversation of a map request have their number in the address; the
// conversation of an application or a sponsorship request is on the page of
// the row that points at it.
import { TICKET_GROUP_SECTIONS } from "@hype/contracts/support-queues";
import {
	MAP_REQUEST_THREADS_PATH,
	SERVER_ORDERS_PATH,
	TITANIUM_REQUESTS_PATH,
} from "@hype/contracts/support-sections";
import { SponsorshipRequestModel, StaffApplicationModel } from "@hype/db";

import { type CaseKind, storeOf } from "./cases";
import { categoryGroup } from "./categories";
import type { ObjectIdType } from "./mongo";

/** Pages with the number in the address, of the kinds that share a group. */
const NUMBER_PAGES: Partial<Record<CaseKind, string>> = {
	"map-request": MAP_REQUEST_THREADS_PATH,
	order: SERVER_ORDERS_PATH,
	titanium: TITANIUM_REQUESTS_PATH,
};

/** Null: a ticket, or a conversation whose application or request was deleted. */
export async function ticketSectionHref(ticket: {
	_id: ObjectIdType;
	category: string;
	number: number;
}): Promise<string | null> {
	const { kind } = storeOf(ticket.category);
	const of = { ticketId: ticket._id };
	if (kind === "application") {
		const row = await StaffApplicationModel.findOne(of, { _id: 1 })
			.sort({ _id: -1 })
			.lean();
		return row ? `/admin/applications/${row._id}` : null;
	}
	if (kind === "sponsorship") {
		const row = await SponsorshipRequestModel.findOne(of, { _id: 1 })
			.sort({ _id: -1 })
			.lean();
		return row ? `/admin/sponsorships/${row._id}` : null;
	}
	const section =
		NUMBER_PAGES[kind] ?? TICKET_GROUP_SECTIONS[categoryGroup(ticket.category)];
	return section ? `${section}/${ticket.number}` : null;
}
