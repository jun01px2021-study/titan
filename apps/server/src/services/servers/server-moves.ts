// Which map pool or template a server is given, and the way back
// (titantf/titan#690). A save writes on its staff log line what each server had
// before; an undo puts that back, but only while nobody changed it since. The
// undo of a log line: ../admin/log-undo. What the pages show: ./server-changes.
import {
	GameServerModel,
	MapPoolModel,
	MapPoolServerModel,
	type mongoose,
	ServerTemplateModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { AdminError } from "../admin/errors";
import {
	type LogTarget,
	logStaffAction,
	type MoveKind,
	type MoveUndo,
	type ServerMove,
	type StaffActor,
} from "../admin/logs";
import { assertServersWithinScope } from "../admin/server-scope";
import { noteTemplateChange } from "./templates/lookup";
import { connectTargets } from "./templates/shared";

type Session = mongoose.ClientSession;

const WORDS: Record<MoveKind, { none: string; one: string }> = {
	"map-pool-servers": { none: "no map pool", one: "map pool" },
	"template-servers": { none: "no template", one: "server template" },
};

/** The staff log target of the servers of one map pool or template. */
export const moveTarget = (kind: MoveKind, id: string): string =>
	`${kind}:${id}`;

/** What a log line stores, so the change can be taken back. */
export const movedServers = (
	kind: MoveKind,
	id: string,
	servers: ServerMove[]
): LogTarget => ({
	target: moveTarget(kind, id),
	undo: { id, kind, servers },
});

/** The map pool or template each server has now; one without is left out. */
export async function placesNow(
	kind: MoveKind,
	serverIds: string[],
	session: Session | null = null
): Promise<Map<string, string>> {
	if (kind === "map-pool-servers") {
		const links = await MapPoolServerModel.find({
			serverId: { $in: serverIds },
		})
			.select("poolId serverId")
			.session(session)
			.lean();
		return new Map(
			links.flatMap(({ poolId, serverId }): [string, string][] =>
				poolId ? [[String(serverId), String(poolId)]] : []
			)
		);
	}
	const templates = await ServerTemplateModel.find({
		serverIds: { $in: serverIds },
	})
		.select("serverIds")
		.session(session)
		.lean();
	return new Map(
		templates.flatMap(({ _id, serverIds: on }) =>
			on.map((serverId): [string, string] => [String(serverId), String(_id)])
		)
	);
}

/** The names of these map pools or templates; one that is gone is left out. */
export async function placeNames(
	kind: MoveKind,
	ids: string[],
	session: Session | null = null
): Promise<Map<string, string>> {
	const docs =
		kind === "map-pool-servers"
			? await MapPoolModel.find({ _id: { $in: ids } })
					.select("name")
					.session(session)
					.lean<{ _id: unknown; name: string }[]>()
			: await ServerTemplateModel.find({ _id: { $in: ids } })
					.select("name")
					.session(session)
					.lean<{ _id: unknown; name: string }[]>();
	return new Map(docs.map((doc) => [String(doc._id), doc.name]));
}

/** Servers by where they go; null is nowhere. */
function byPlace(moves: readonly ServerMove[]): Map<string | null, string[]> {
	const out = new Map<string | null, string[]>();
	for (const { before, serverId } of moves) {
		out.set(before, [...(out.get(before) ?? []), serverId]);
	}
	return out;
}

async function givePools(
	moves: readonly ServerMove[],
	session: Session
): Promise<void> {
	await MapPoolServerModel.bulkWrite(
		moves.map(({ before, serverId }) => ({
			updateOne: {
				filter: { serverId },
				update: { $set: { poolId: before } },
				upsert: true,
			},
		})),
		{ session }
	);
}

async function giveTemplates(
	moves: readonly ServerMove[],
	session: Session
): Promise<void> {
	const all = moves.map(({ serverId }) => serverId);
	await ServerTemplateModel.updateMany(
		{ serverIds: { $in: all } },
		{ $pull: { serverIds: { $in: all } } },
		{ session }
	);
	for (const [id, servers] of byPlace(moves)) {
		if (id) {
			// biome-ignore lint/performance/noAwaitInLoops: one session, one operation at a time
			await ServerTemplateModel.updateOne(
				{ _id: id },
				{ $addToSet: { serverIds: { $each: servers } } },
				{ session }
			);
		}
	}
	// Each server reads what is on or off again. Two saves for one server also
	// meet on this row, so it cannot end up on two templates.
	await noteTemplateChange(all, session);
}

const changedSince = (message: string) =>
	new AdminError(409, "CHANGED_SINCE", message);

/**
 * Puts servers back on the map pool or template they had before a change. Asks
 * the same as the change itself: an admin (the route) whose grant covers these
 * servers. Everything goes back, or nothing: a server that was moved again, or
 * a pool or template that is gone, refuses the whole undo.
 */
export async function moveServersBack(
	actor: StaffActor,
	{ id, kind, servers }: MoveUndo,
	reason: string
): Promise<void> {
	const serverIds = servers.map(({ serverId }) => serverId);
	await assertServersWithinScope(actor, serverIds);
	const addresses = await connectTargets();
	const nameOf = (server: string) => addresses.get(server) ?? server;
	const { none, one } = WORDS[kind];
	await withTransaction(async (session) => {
		const known = await GameServerModel.countDocuments({
			_id: { $in: serverIds },
		}).session(session);
		if (known !== serverIds.length) {
			throw changedSince(
				"A server of this change is no longer in the registry. Set the others by hand."
			);
		}
		const now = await placesNow(kind, serverIds, session);
		const moved = servers.filter(
			({ after, serverId }) => (now.get(serverId) ?? null) !== after
		);
		if (moved.length > 0) {
			throw changedSince(
				`Staff changed the ${one} of ${moved.map((m) => nameOf(m.serverId)).join(", ")} again later. Set it by hand.`
			);
		}
		const names = await placeNames(
			kind,
			[id, ...servers.flatMap(({ before }) => before ?? [])],
			session
		);
		if (servers.some(({ before }) => before !== null && !names.has(before))) {
			throw changedSince(
				`The ${one} a server had before is deleted. Set it by hand.`
			);
		}
		if (kind === "map-pool-servers") {
			await givePools(servers, session);
		} else {
			await giveTemplates(servers, session);
		}
		const back = [...byPlace(servers)].map(([before, list]) => {
			const place = before ? `${one} ${names.get(before)}` : none;
			return `${list.map(nameOf).join(", ")} back on ${place}`;
		});
		await logStaffAction(
			actor,
			`${one} ${names.get(id) ?? "that is gone"} (${id}): ${back.join("; ")}; ${reason}`,
			{
				on: movedServers(
					kind,
					id,
					servers.map(({ after, before, serverId }) => ({
						after: before,
						before: after,
						serverId,
					}))
				),
				session,
			}
		);
	});
}
