// A map add as the page gets it (titantf/titan#1489).
import {
	MAP_ADD_STEPS,
	type MapAdd,
	type MapAddUpload,
} from "@hype/contracts/staff-map-adds";
import type { MapAddRow } from "@hype/db";

import type { StaffActor } from "../../admin/logs";
import { placesOf } from "./places";

/** Something failed or waits, so Retry does something. */
export const isStuck = ({ servers, steps }: MapAddRow): boolean =>
	[...MAP_ADD_STEPS.map((id) => steps[id]), ...servers].some(
		({ state }) => state === "failed" || state === "waiting"
	);

const uploadOf = (row: MapAddRow, viewer: StaffActor): MapAddUpload | null =>
	row.source === "upload" && !row.requestedAt
		? {
				mine: row.actor.id === String(viewer.id),
				parts: row.files.map(({ got, name }) => ({
					file: name,
					got: got.toSorted((a, b) => a - b),
				})),
			}
		: null;

export const toView = (row: MapAddRow, viewer: StaffActor): MapAdd => ({
	...placesOf(row),
	addedBy: row.actor.name,
	canRetry: isStuck(row),
	createdAt: row.createdAt?.toISOString() ?? null,
	files: row.files.map(({ kind, name, size }) => ({ kind, name, size })),
	id: String(row._id),
	map: row.map,
	open: row.open,
	servers: row.servers.map(({ message, serverId, state }) => ({
		message,
		serverId: String(serverId),
		state,
	})),
	source: row.source,
	steps: MAP_ADD_STEPS.map((id) => ({
		at: row.steps[id].at?.toISOString() ?? null,
		id,
		message: row.steps[id].message,
		state: row.steps[id].state,
	})),
	title: row.title,
	upload: uploadOf(row, viewer),
	workshopId: row.workshopId,
});
