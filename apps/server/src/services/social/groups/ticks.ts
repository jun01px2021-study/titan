// Read ticks of guild and group chats (#1964): whose reading counts for a
// message. The rules are those of private messages (../messages/ticks.ts),
// member by member: both have ticks on, on since before the message, and
// neither blocked the other. Turned on again, ticks start over, so what was
// read before stays hidden. `readSeq` leaves this folder only through here.
import {
	GroupChatMemberModel,
	GuildMemberModel,
	type mongoose,
	ProfileModel,
} from "@hype/db";

import { blockedEitherWay } from "../block-checks";
import type { OpenChat } from "./access";

type ObjectId = mongoose.Types.ObjectId;
type Session = mongoose.ClientSession;

/** One member in the chat now, and how far they read. */
export interface Party {
	joinedAt: Date;
	muted: boolean;
	readAt: Date | null;
	readSeq: number;
	/** Null: a guild member who never opened the chat. */
	sinceSeq: number | null;
	userId: ObjectId;
}

interface StateRow {
	joinedAt: Date;
	muted?: boolean;
	readAt?: Date | null;
	readSeq: number;
	sinceSeq: number;
	userId: ObjectId;
}

const PARTY_FIELDS = {
	joinedAt: 1,
	muted: 1,
	readAt: 1,
	readSeq: 1,
	sinceSeq: 1,
	userId: 1,
} as const;

/** Everybody in the chat now with what the chat keeps about them. */
export async function partiesOf(
	chat: Pick<OpenChat, "_id" | "kind">,
	session?: Session
): Promise<Party[]> {
	const options = session ? { session } : {};
	const states = await GroupChatMemberModel.find(
		{ chatId: chat._id, kind: chat.kind },
		PARTY_FIELDS,
		options
	).lean<StateRow[]>();
	if (chat.kind === "group") {
		return states.map((row) => ({
			...row,
			muted: row.muted === true,
			readAt: row.readAt ?? null,
		}));
	}
	const members = await GuildMemberModel.find(
		{ guildId: chat._id },
		{ joinedAt: 1, userId: 1 },
		options
	).lean<{ joinedAt: Date; userId: ObjectId }[]>();
	const byId = new Map(states.map((row) => [String(row.userId), row]));
	return members.map(({ joinedAt, userId }) => {
		const state = byId.get(String(userId));
		// A row of an earlier stay in the guild says nothing about this one.
		const current = state?.joinedAt.getTime() === joinedAt.getTime();
		return {
			joinedAt,
			muted: state?.muted === true,
			readAt: (current && state?.readAt) || null,
			readSeq: current && state ? state.readSeq : 0,
			sinceSeq: current && state ? state.sinceSeq : null,
			userId,
		};
	});
}

/** From when on each player's reading shows; players with ticks off miss. */
export async function ticksOnSince(
	userIds: readonly ObjectId[],
	session?: Session
): Promise<Map<string, number>> {
	const rows = await ProfileModel.find(
		{ userId: { $in: [...userIds] } },
		{ "settings.readTicks": 1, "settingsUpdatedAt.readTicks": 1, userId: 1 },
		session ? { session } : {}
	).lean<
		{
			settings?: { readTicks?: boolean | null };
			settingsUpdatedAt?: { readTicks?: Date };
			userId: ObjectId;
		}[]
	>();
	return new Map(
		rows
			.filter((row) => row.settings?.readTicks !== false)
			.map((row) => [
				String(row.userId),
				row.settingsUpdatedAt?.readTicks?.getTime() ?? 0,
			])
	);
}

export interface TickedMessage {
	createdAt: Date;
	senderId: ObjectId;
	seq: number;
}

/** Whether a member's reading counts for this message at all. */
export function counts(
	party: Party,
	message: TickedMessage,
	since: ReadonlyMap<string, number>
): boolean {
	const from = since.get(String(party.userId));
	return (
		from !== undefined &&
		from <= message.createdAt.getTime() &&
		!party.userId.equals(message.senderId) &&
		(party.sinceSeq === null
			? party.joinedAt <= message.createdAt
			: party.sinceSeq < message.seq)
	);
}

export interface Ticks {
	/** Members who count for a message, whether they read it or not. */
	countingFor: (message: TickedMessage) => Party[];
}

/** The ticks on the viewer's own messages, or null: they have ticks off. */
export async function ticksFor(
	viewerId: ObjectId,
	chat: OpenChat
): Promise<Ticks | null> {
	const parties = (await partiesOf(chat)).filter(
		(party) => !party.userId.equals(viewerId)
	);
	const others = parties.map((party) => party.userId);
	const [since, blocked] = await Promise.all([
		ticksOnSince([viewerId, ...others]),
		blockedEitherWay(viewerId, others),
	]);
	const mine = since.get(String(viewerId));
	if (mine === undefined) {
		return null;
	}
	const open = parties.filter((party) => !blocked.has(String(party.userId)));
	return {
		countingFor: (message) =>
			mine <= message.createdAt.getTime()
				? open.filter((party) => counts(party, message, since))
				: [],
	};
}
