import { ANY } from "./any-select";
import { EVENT_STATUSES, type EventFilterInput } from "./event-filters";

/**
 * The page's filters in the address. One list, so a link that names a server
 * (a staff notification) wins over the choices this browser remembers. The
 * player and the type are searches: kept in the address, not remembered.
 */
export const EVENT_VIEW = {
	flagged: "",
	player: "",
	server: ANY,
	status: ANY,
	"type-q": "",
};

export type EventView = Record<keyof typeof EVENT_VIEW, string>;

/** The address can say anything: an unknown status is any status. */
export const statusOf = (view: EventView): string =>
	EVENT_STATUSES.find((status) => status === view.status) ?? ANY;

/** The filters of the event audit, as its request takes them. */
export function eventInput(view: EventView): EventFilterInput {
	const status = statusOf(view);
	return {
		flagged: view.flagged !== "",
		serverId: view.server && view.server !== ANY ? view.server : null,
		status: status === ANY ? null : status,
		steamId: view.player,
		type: view["type-q"],
	};
}
