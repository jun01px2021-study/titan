// Holds: players whose rows no retention rule deletes while the hold lasts.
// - Active bans: a `bans` row that is permanent or not yet expired and not
//   revoked, or the ban mirrored onto `user.banned` (the sign-in check).
// - Open tickets, bug and player reports and ban appeals: the author, every
//   SteamID written in them or their replies, and the player a player report
//   names (`ref.id`, the nickname typed in the form). Not the ticket of a
//   staff application decided long ago (./application-decision).
// Each held player is held by user id, SteamID64 and lower-case name, so a
// row that carries only one of them is still found.
import { OPEN_BAN_APPEAL_STATUSES } from "@hype/contracts/ban-appeal";
import {
	BanAppealMessageModel,
	BanAppealModel,
	BanModel,
	TICKET_STATUS,
	UserModel,
} from "@hype/db";

import {
	CASE_STORES,
	type CaseStore,
	copiedTicketIds,
	MOVED_STORES,
} from "../support/cases";
import type { ObjectIdType } from "../support/mongo";
import { settledApplicationTicketIds } from "./application-decision";
import { steamIdsIn } from "./steam-mentions";

/** Case-insensitive, like the names players type into a report. */
const NAME_COLLATION = { locale: "en", strength: 2 } as const;

export interface Holds {
	/** Active `bans` rows plus users still banned through `user.banned`. */
	activeBans: number;
	/** Lower-case names of held players and nicknames named by open reports. */
	names: ReadonlySet<string>;
	/** Open reports and ban appeals count here too. */
	openTickets: number;
	steamIds: ReadonlySet<string>;
	userIds: ReadonlySet<string>;
}

interface Seeds {
	names: Set<string>;
	nicknames: Set<string>;
	steamIds: Set<string>;
	userIds: Set<string>;
}

const addId = (set: Set<string>, value: unknown) => {
	if (value !== null && value !== undefined && String(value) !== "") {
		set.add(String(value));
	}
};

async function addActiveBans(seeds: Seeds, now: Date): Promise<number> {
	const [rows, mirrored] = await Promise.all([
		BanModel.find(
			{
				$or: [{ permanent: true }, { expiresAt: { $gt: now } }],
				revokedAt: { $exists: false },
			},
			{ steamId: 1, userId: 1 }
		).lean(),
		UserModel.find(
			{
				$or: [{ banExpires: null }, { banExpires: { $gt: now } }],
				banned: true,
			},
			{ _id: 1, steamId: 1 }
		).lean(),
	]);
	for (const row of rows) {
		addId(seeds.steamIds, row.steamId);
		addId(seeds.userIds, row.userId);
	}
	for (const user of mirrored) {
		addId(seeds.steamIds, user.steamId);
		addId(seeds.userIds, user._id);
	}
	return rows.length + mirrored.length;
}

/** Open records of one kind; `own` leaves out the ones that hold nobody. */
async function addOpenCases(
	seeds: Seeds,
	store: CaseStore,
	own: { _id?: { $nin: ObjectIdType[] } }
): Promise<number> {
	const tickets = await store.records
		.find(
			{ ...own, status: { $ne: TICKET_STATUS.closed } },
			{ message: 1, ref: 1, steamId: 1, subject: 1, userId: 1 }
		)
		.lean();
	if (tickets.length === 0) {
		return 0;
	}
	const replies = await store.messages
		.find({ ticketId: { $in: tickets.map((t) => t._id) } }, { message: 1 })
		.lean();
	const texts = replies.map((r) => r.message);
	for (const ticket of tickets) {
		addId(seeds.userIds, ticket.userId);
		addId(seeds.steamIds, ticket.steamId);
		const refId = ticket.ref?.id ?? "";
		texts.push(ticket.subject, ticket.message, refId);
		if (ticket.ref?.type === "player" && refId.trim() !== "") {
			seeds.nicknames.add(refId.trim().toLowerCase());
		}
	}
	for (const text of texts) {
		for (const id of steamIdsIn(text ?? "")) {
			seeds.steamIds.add(id);
		}
	}
	return tickets.length;
}

/** Open support tickets, bug reports and player reports. */
async function addOpenTickets(seeds: Seeds, now: Date): Promise<number> {
	const [copied, settled] = await Promise.all([
		copiedTicketIds(),
		settledApplicationTicketIds(now),
	]);
	let open = await addOpenCases(seeds, CASE_STORES.ticket, {
		_id: { $nin: [...copied, ...settled] },
	});
	for (const store of MOVED_STORES) {
		// biome-ignore lint/performance/noAwaitInLoops: one kind at a time keeps the load flat
		open += await addOpenCases(seeds, store, { _id: { $nin: settled } });
	}
	return open;
}

async function addOpenAppeals(seeds: Seeds): Promise<number> {
	const appeals = await BanAppealModel.find(
		{ status: { $in: [...OPEN_BAN_APPEAL_STATUSES] } },
		{ message: 1, steamId: 1, userId: 1 }
	).lean();
	if (appeals.length === 0) {
		return 0;
	}
	const replies = await BanAppealMessageModel.find(
		{ appealId: { $in: appeals.map((a) => a._id) } },
		{ message: 1 }
	).lean();
	for (const appeal of appeals) {
		addId(seeds.userIds, appeal.userId);
		addId(seeds.steamIds, appeal.steamId);
	}
	for (const { message } of [...appeals, ...replies]) {
		for (const id of steamIdsIn(message ?? "")) {
			seeds.steamIds.add(id);
		}
	}
	return appeals.length;
}

/** Complete every held player's ids and name from their user document. */
async function addUsers(seeds: Seeds): Promise<void> {
	const byId = [...seeds.userIds];
	const bySteamId = [...seeds.steamIds];
	const [known, named] = await Promise.all([
		byId.length + bySteamId.length === 0
			? []
			: UserModel.find(
					{
						$or: [{ _id: { $in: byId } }, { steamId: { $in: bySteamId } }],
					},
					{ _id: 1, name: 1, steamId: 1 }
				).lean(),
		seeds.nicknames.size === 0
			? []
			: UserModel.find(
					{ name: { $in: [...seeds.nicknames] } },
					{ _id: 1, name: 1, steamId: 1 }
				)
					.collation(NAME_COLLATION)
					.lean(),
	]);
	for (const user of [...known, ...named]) {
		addId(seeds.userIds, user._id);
		addId(seeds.steamIds, user.steamId);
		if (user.name) {
			seeds.names.add(user.name.toLowerCase());
		}
	}
	for (const nickname of seeds.nicknames) {
		seeds.names.add(nickname);
	}
}

/** Every hold that applies right now. Reads only. */
export async function loadHolds(now: Date): Promise<Holds> {
	const seeds: Seeds = {
		names: new Set(),
		nicknames: new Set(),
		steamIds: new Set(),
		userIds: new Set(),
	};
	const activeBans = await addActiveBans(seeds, now);
	const openTickets =
		(await addOpenTickets(seeds, now)) + (await addOpenAppeals(seeds));
	await addUsers(seeds);
	return {
		activeBans,
		names: seeds.names,
		openTickets,
		steamIds: seeds.steamIds,
		userIds: seeds.userIds,
	};
}
