// The rows of "Challenge now" (#1894): one per player who asked, how a step is
// written, and what the page is told about it. The steps are in ./steps.ts.
import type {
	ChallengeState,
	ChallengeTarget,
} from "@hype/contracts/challenge-now";
import {
	type ChallengeNow,
	ChallengeNowModel,
	type mongoose,
	RconCommandModel,
} from "@hype/db";

import { logEvent } from "../../../lib/request-log";
import { prettyMapName } from "../format";
import type { Waiting } from "./rules";
import type { World, WorldServer } from "./world";

export type ObjectId = mongoose.Types.ObjectId;
export type Row = ChallengeNow & { _id: ObjectId; target: ChallengeTarget };
export type Fields = Partial<ChallengeNow>;

/** Who asked within this is in line; a closed page is passed over. */
const FRESH_MS = 30_000;

export const IDLE: ChallengeState = {
	joinedAt: null,
	line: 0,
	map: "",
	match: null,
	server: "",
	state: "idle",
	target: null,
	title: "",
};

/** Waiting, with nothing kept: the player's place in line stays. */
export const WAITING = {
	commandId: null,
	heldServerId: null,
	holdUntil: null,
	map: "",
	matchId: null,
	mission: null,
	reservedUntil: null,
	sentAt: null,
	serverId: null,
	state: "waiting",
} as const satisfies Fields;

export const later = (now: Date, ms: number) => new Date(now.getTime() + ms);

/** One line per step: `challenge` is the id the game server logs too. */
export const logStep = (
	row: Row,
	name: string,
	more: Record<string, unknown> = {}
) =>
	logEvent("info", {
		action: `servers.challenge.${name}`,
		challenge: {
			[name]: {
				id: row.matchId,
				map: row.map,
				mission: row.mission,
				request: String(row._id),
				serverId: row.serverId ? String(row.serverId) : null,
				...more,
			},
		},
	});

/** Takes the row one step further. Null: another page did that already. */
export const step = (row: Row, fields: Fields): Promise<Row | null> =>
	ChallengeNowModel.findOneAndUpdate(
		{ _id: row._id, rev: row.rev },
		{ $inc: { rev: 1 }, $set: fields },
		{ returnDocument: "after" }
	).lean<Row | null>();

/** A command the server has not taken yet is not run any more. */
export async function dropCommand({ commandId }: Pick<Row, "commandId">) {
	if (commandId) {
		await RconCommandModel.deleteOne({ _id: commandId, issued: false });
	}
}

/** Servers whose time is up are free again, page open or not. */
export const releaseLapsed = (now: Date) =>
	ChallengeNowModel.updateMany(
		{ heldServerId: { $type: "objectId" }, holdUntil: { $lt: now } },
		{ $inc: { rev: 1 }, $set: { heldServerId: null } }
	);

export const matchOf = (row: Row, server: WorldServer | undefined) => ({
	connectUrl: server?.connectUrl ?? "",
	id: row.matchId ?? "",
	map: prettyMapName(row.map || (server?.map ?? "")),
	reservedUntil: (row.reservedUntil ?? row.seenAt).toISOString(),
	server: server?.name ?? "",
});

export function stateOf(row: Row, world: World, line = 0): ChallengeState {
	const server = world.get(String(row.serverId));
	return {
		...IDLE,
		joinedAt: row.joinedAt.toISOString(),
		line,
		map: prettyMapName(row.map),
		match: row.state === "ready" ? matchOf(row, server) : null,
		server: server?.name ?? "",
		state: row.state,
		target: row.target,
		title: row.title,
	};
}

/** Everybody in line now, the player included. */
export async function loadLine(row: Row, now: Date): Promise<Waiting[]> {
	const others = await ChallengeNowModel.find({
		_id: { $ne: row._id },
		seenAt: { $gte: later(now, -FRESH_MS) },
		state: "waiting",
	}).lean<Row[]>();
	return [row, ...others].map((one) => ({
		id: String(one._id),
		joinedAt: one.joinedAt,
		party: one.party,
		partyId: one.partyId ? String(one.partyId) : null,
		pings: one.pings as Record<string, number>,
		target: one.target,
		tried: new Set(
			one.tried
				.filter(({ until }) => until.getTime() > now.getTime())
				.map(({ serverId }) => serverId)
		),
	}));
}

export const loadHeld = async () => {
	const rows = await ChallengeNowModel.find({
		heldServerId: { $type: "objectId" },
	})
		.select("heldServerId partyId")
		.lean();
	return rows.map((one) => ({
		partyId: one.partyId ? String(one.partyId) : null,
		serverId: String(one.heldServerId),
	}));
};
