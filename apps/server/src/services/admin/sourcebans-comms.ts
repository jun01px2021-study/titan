// The old SourceBans mutes and gags on the Ban Board (titantf/titan#433):
// copies them from the archive (`legacy_bans_comms`, never changed) into
// `sourcebans_comms`, which only the public Ban Board reads. Nobody is muted
// or gagged by it, and it writes nothing else: no ban, no Discord, no
// notification, no admin XP, no strike. A second run changes nothing.
import type { PublicCommType } from "@hype/contracts/public-bans";
import { mongoose, SourceBansCommModel } from "@hype/db";

import { archiveSteamId, toDate, toNumber } from "./sourcebans-restore-plan";

const SOURCE = "legacy_bans_comms";

/** The only fields read: no staff member, address or staff note. */
const SOURCE_FIELDS = {
	_id: 0,
	authid: 1,
	bid: 1,
	created: 1,
	ends: 1,
	legacyId: 1,
	length: 1,
	RemovedOn: 1,
	RemoveType: 1,
	reason: 1,
	type: 1,
} as const;

/** SourceBans `type`. */
const TYPES = new Map<number | null, PublicCommType>([
	[1, "mute"],
	[2, "gag"],
]);
/** SourceBans `RemoveType`: U taken back, D deleted (E ran out by itself). */
const LIFTED = new Set<unknown>(["U", "D"]);

/** IPv4 and email addresses; the archive had them removed already. */
const ADDRESS_RE =
	/\b(?:\d{1,3}\.){3}\d{1,3}\b|[\w.+-]+@[\w-]+(?:\.[\w-]+)+/gu;

/** Why a row of the archive is left out. */
export const COMM_PROBLEMS = [
	"no-steamid",
	"other-type",
	"unreadable",
] as const;
export type CommProblem = (typeof COMM_PROBLEMS)[number];

export interface OldComm {
	createdAt: Date;
	expiresAt?: Date;
	permanent: boolean;
	reason: string;
	revokedAt?: Date;
	sbppId: number;
	steamId: string;
	type: PublicCommType;
}

/** One row of the archive as the board keeps it, or why it cannot be. */
export function readComm(row: Record<string, unknown>): CommProblem | OldComm {
	const type = TYPES.get(toNumber(row.type));
	if (!type) {
		return "other-type";
	}
	const steamId = archiveSteamId(row.authid);
	if (!steamId) {
		return "no-steamid";
	}
	const sbppId = toNumber(row.bid ?? row.legacyId);
	const createdAt = toDate(row.created);
	const length = toNumber(row.length);
	const permanent = length === 0;
	const expiresAt = permanent ? null : toDate(row.ends);
	if (
		sbppId === null ||
		length === null ||
		!createdAt ||
		!(permanent || expiresAt)
	) {
		return "unreadable";
	}
	return {
		createdAt,
		...(expiresAt ? { expiresAt } : {}),
		permanent,
		reason: (typeof row.reason === "string" ? row.reason : "").replace(
			ADDRESS_RE,
			"[removed]"
		),
		...(LIFTED.has(row.RemoveType)
			? { revokedAt: toDate(row.RemovedOn) ?? createdAt }
			: {}),
		sbppId,
		steamId,
		type,
	};
}

/** What the board shows of a row, to tell a changed one from an equal one. */
const shown = (c: {
	createdAt: Date;
	expiresAt?: Date | null;
	permanent?: boolean | null;
	reason?: string | null;
	revokedAt?: Date | null;
	steamId: string;
	type: string;
}) =>
	JSON.stringify([
		c.type,
		c.steamId,
		c.reason,
		c.createdAt,
		c.expiresAt ?? null,
		c.permanent,
		c.revokedAt ?? null,
	]);

export interface CommImport {
	changed: number;
	leftOut: Record<CommProblem, number>;
	new: number;
	/** The rows of the archive that go on the board. */
	rows: OldComm[];
	/** Rows in the archive. */
	source: number;
	unchanged: number;
	written: number;
}

/** Copies the archive to the board; without `write` it only counts. */
export async function importSourceBansComms({
	write,
}: {
	write: boolean;
}): Promise<CommImport> {
	const source = await mongoose.connection
		.collection(SOURCE)
		.find({}, { projection: SOURCE_FIELDS })
		.toArray();
	const leftOut = { "no-steamid": 0, "other-type": 0, unreadable: 0 };
	const rows: OldComm[] = [];
	for (const row of source) {
		const comm = readComm(row);
		if (typeof comm === "string") {
			leftOut[comm] += 1;
		} else {
			rows.push(comm);
		}
	}
	const stored = new Map(
		(await SourceBansCommModel.find().lean()).map((c) => [c.sbppId, shown(c)])
	);
	const todo = rows.filter((c) => stored.get(c.sbppId) !== shown(c));
	const added = todo.filter((c) => !stored.has(c.sbppId)).length;
	let written = 0;
	if (write && todo.length > 0) {
		const result = await SourceBansCommModel.bulkWrite(
			todo.map((replacement) => ({
				replaceOne: {
					filter: { sbppId: replacement.sbppId },
					replacement,
					upsert: true,
				},
			}))
		);
		written = result.upsertedCount + result.modifiedCount;
	}
	return {
		changed: todo.length - added,
		leftOut,
		new: added,
		rows,
		source: source.length,
		unchanged: rows.length - todo.length,
		written,
	};
}

/**
 * Takes every old mute and gag off the board again. The collection holds
 * nothing but this import, and the archive stays, so a new import brings
 * them back. Answers how many there are (or were, with `write`).
 */
export async function undoSourceBansComms({
	write,
}: {
	write: boolean;
}): Promise<number> {
	if (!write) {
		return await SourceBansCommModel.countDocuments();
	}
	const { deletedCount } = await SourceBansCommModel.deleteMany({});
	return deletedCount;
}
