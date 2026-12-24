// The admin page a number opens at when its record is not in the ticket queues
// any more (#1363, #1629), so an old /admin/support/tickets/<n> link still
// leads there. A bug report or a report has its number in the address; the
// conversation of an application or a sponsorship request is on the page of
// the row that points at it.
import { TICKET_GROUP_SECTIONS } from "@hype/contracts/support-queues";
import { SponsorshipRequestModel, StaffApplicationModel } from "@hype/db";

import { storeOf } from "./cases";
import { categoryGroup } from "./categories";
import type { ObjectIdType } from "./mongo";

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
	const section = TICKET_GROUP_SECTIONS[categoryGroup(ticket.category)];
	return section ? `${section}/${ticket.number}` : null;
}
