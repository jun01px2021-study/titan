/**
 * Staff console: the last changes of which servers have a map pool or a
 * template (titantf/titan#690), with an undo. The undo is the one of the staff
 * log: `POST /api/admin/logs/:id/undo` with the id of the change.
 */

/** Changes one page shows. */
export const SERVER_CHANGES_SHOWN = 10;

/**
 * `changed`: a server was moved again later, what it had is gone, or staff with
 * a higher role did it.
 */
export const SERVER_CHANGE_STATES = ["changed", "ready", "undone"] as const;
export type ServerChangeState = (typeof SERVER_CHANGE_STATES)[number];

export interface ServerChange {
	/** The staff member who saved it. */
	by: string;
	createdAt: string | null;
	/** The staff log entry. */
	id: string;
	/** Names of the servers it was taken off. */
	off: string[];
	/** Names of the servers that got it. */
	on: string[];
	state: ServerChangeState;
	undoneBy: string | null;
}

/** GET /map-pools/:id/server-changes and /templates/:id/server-changes */
export interface ServerChangeList {
	items: ServerChange[];
}
