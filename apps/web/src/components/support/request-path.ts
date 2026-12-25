import type { TicketListItem } from "@hype/contracts/support";

import { banAppealHref } from "@/components/core/ban-appeal-status";

import { ticketPath } from "./format";

/** A row of "My requests": a ban appeal opens on the ban page (#1629). */
export const requestPath = (
	n: number,
	{ kind }: Pick<TicketListItem, "kind">
): string => {
	if (kind === "appeal") {
		return banAppealHref(n);
	}
	return ticketPath(n);
};
