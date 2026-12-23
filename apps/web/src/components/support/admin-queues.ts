// The Support / Maps switch of the staff ticket list (#857). The header
// counts the queue the list shows, so "N open" is what the Open tab lists.
import type { TicketFacet, TicketQueue } from "@hype/contracts/support-queues";

/** Open (not closed) tickets of one queue, from the list's `queues`. */
export function openIn(queues: TicketFacet[], queue: TicketQueue): number {
	return queues.find((facet) => facet.key === queue)?.count ?? 0;
}
