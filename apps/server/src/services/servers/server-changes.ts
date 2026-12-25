// The last changes of which servers have a map pool or a template
// (titantf/titan#690), for its page: what each one did, and whether it can
// still be undone. Read from the staff log, where every save writes what it
// changed (./server-moves); undone there too (../admin/log-undo).
import type { Role } from "@hype/auth";
import {
	SERVER_CHANGES_SHOWN,
	type ServerChange,
	type ServerChangeState,
} from "@hype/contracts/staff-server-changes";
import { GameServerModel, ServerLogModel } from "@hype/db";

import { toLogRowsWithUndo } from "../admin/log-undo";
import type { MoveKind, MoveUndo } from "../admin/logs";
import { STAFF_PLACE_FIELDS, staffPlace } from "./format";
import { liveHostnames } from "./live-names";
import { moveTarget, placeNames, placesNow } from "./server-moves";

/** Newest first. `viewer` may not undo what staff with a higher role did. */
export async function serverChanges(
	kind: MoveKind,
	id: string,
	viewer: { role: Role }
): Promise<ServerChange[]> {
	const docs = await ServerLogModel.find({
		target: moveTarget(kind, id),
		undo: { $exists: true },
	})
		.sort({ createdAt: -1 })
		.limit(SERVER_CHANGES_SHOWN)
		.lean();
	if (docs.length === 0) {
		return [];
	}
	const undos = docs.map((doc) => doc.undo as MoveUndo);
	const moves = undos.flatMap((undo) => undo.servers);
	const serverIds = [...new Set(moves.map(({ serverId }) => serverId))];
	const [rows, servers, hostnames, now, before] = await Promise.all([
		toLogRowsWithUndo(docs, viewer),
		GameServerModel.find({ _id: { $in: serverIds } })
			.select(STAFF_PLACE_FIELDS)
			.lean(),
		liveHostnames(),
		placesNow(kind, serverIds),
		placeNames(kind, [...new Set(moves.flatMap((move) => move.before ?? []))]),
	]);
	const names = new Map(
		servers.map((server) => {
			const serverId = String(server._id);
			return [serverId, staffPlace(server, hostnames.get(serverId)).name];
		})
	);
	const canGoBack = ({ servers: list }: MoveUndo) =>
		list.every(
			(move) =>
				names.has(move.serverId) &&
				(now.get(move.serverId) ?? null) === move.after &&
				(move.before === null || before.has(move.before))
		);
	return rows.map((row, i) => {
		const undo = undos[i] as MoveUndo;
		const named = (on: boolean) =>
			undo.servers
				.filter(({ after }) => (after === id) === on)
				.map(({ serverId }) => names.get(serverId) ?? "a removed server");
		let state: ServerChangeState = "changed";
		if (row.undo?.state === "undone") {
			state = "undone";
		} else if (row.undo && canGoBack(undo)) {
			state = "ready";
		}
		return {
			by: row.name,
			createdAt: row.createdAt || null,
			id: row.id,
			off: named(false),
			on: named(true),
			state,
			undoneBy: row.undo?.state === "undone" ? row.undo.by : null,
		};
	});
}
