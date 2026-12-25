// The Support / Maps switch of the staff ticket list (#857). The header
// counts the queue the list shows, so "N open" is what the Open tab lists.
// And the choices of its category filter (#534).
import type { ListOption } from "@hype/contracts/list-options";
import type { TicketFacet, TicketQueue } from "@hype/contracts/support-queues";

/** Open (not closed) tickets of one queue, from the list's `queues`. */
export function openIn(queues: TicketFacet[], queue: TicketQueue): number {
	return queues.find((facet) => facet.key === queue)?.count ?? 0;
}

const choice = ({ count, key, label }: TicketFacet): ListOption => ({
	label: `${label} (${count.toLocaleString("en-US")})`,
	value: key,
});

/**
 * The category filter's choices with their counts. The category in the address
 * stays a choice when the group or status picked with it leaves it no ticket,
 * so the filter never hides what narrows the list.
 */
export function categoryChoices(
	categories: readonly TicketFacet[],
	picked?: string
): ListOption[] {
	const choices = categories.filter((facet) => facet.key).map(choice);
	if (picked && !categories.some((facet) => facet.key === picked)) {
		choices.push(choice({ count: 0, key: picked, label: picked }));
	}
	return choices;
}
