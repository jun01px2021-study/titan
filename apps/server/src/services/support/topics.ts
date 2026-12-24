// Public support topics (#166): a ticket's owner chooses what everyone may
// read of it, and staff can take it back or lock it.
//
// A topic is a copy (packages/db support-topics.ts): the ticket's own text and
// the replies its owner picked. A reply that comes later, a file or anything
// staff wrote about the ticket is not in it, so nothing becomes public unless
// the owner says yes to that very message. Only the categories in
// PUBLIC_TOPIC_CATEGORIES can have one. Reading topics is in ./topic-list.ts.
import {
	canBePublicTopic,
	type TicketTopic,
	type TopicStaffAction,
	type TopicState,
} from "@hype/contracts/support-topics";
import { SupportReplyModel, SupportTopicModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { logStaffAction, type StaffActor } from "../admin/logs";
import { assertItemsShareable } from "../social/item-share";
import { retryOnDuplicate } from "../workshop/social-tx";
import { storeOf, storeOfNumber } from "./cases";
import { SupportError, supportConflict, supportNotFound } from "./errors";
import type { ClientSession, ObjectIdType } from "./mongo";
import { notifyUser, type SupportNotification } from "./notify";
import type { Actor } from "./tickets";

/** What a topic needs to know of its ticket. */
interface TopicTicket {
	_id: ObjectIdType;
	category: string;
	createdAt?: Date | null;
	message?: string | null;
	number: number;
	ref?: { type?: string | null } | null;
	subject: string;
	userId: ObjectIdType;
}

type TopicFlags = Pick<TopicState, "number"> & {
	hidden?: boolean | null;
	locked?: boolean | null;
	shared?: boolean | null;
};

/** Anything but a clear yes of the owner and no staff "no" is private. */
export function topicState(row: TopicFlags): TopicState {
	const shared = row.shared === true;
	const allowed = row.hidden === false;
	let visibility: TopicState["visibility"] = "hidden";
	if (allowed) {
		visibility = shared ? "public" : "withdrawn";
	}
	return {
		locked: row.locked === true,
		number: row.number,
		shared,
		visibility,
	};
}

/**
 * Whether a ticket may be public at all: a plain ticket (no report,
 * application, bug or order, by its category and by what it points at) of a
 * category on the list.
 */
export const mayBePublic = (
	ticket: Pick<TopicTicket, "category" | "ref">
): boolean =>
	canBePublicTopic(ticket.category) &&
	storeOf(ticket.category).kind === "ticket" &&
	!ticket.ref?.type;

function assertMayBePublic(ticket: Pick<TopicTicket, "category" | "ref">) {
	if (!mayBePublic(ticket)) {
		throw new SupportError(
			400,
			"TOPIC_CATEGORY",
			"Tickets of this category are always private."
		);
	}
}

interface TopicSource {
	createdAt?: Date | null;
	message: string;
	replyId: ObjectIdType | null;
	staff: boolean;
}

const toPost = ({ createdAt, message, replyId, staff }: TopicSource) => ({
	message,
	replyId,
	sentAt: createdAt ?? new Date(),
	staff,
});

/** The ticket's own text, always the first message of its topic. */
const firstPost = (ticket: TopicTicket) =>
	toPost({
		createdAt: ticket.createdAt,
		message: ticket.message ?? "",
		replyId: null,
		staff: false,
	});

const wordsOf = (posts: readonly { message: string }[]) =>
	posts.map((post) => post.message).join("\n\n");

/**
 * Makes a ticket that was just opened public with its own text, in the
 * transaction that opens it.
 */
export async function createTopicWithTicket(
	ticket: TopicTicket,
	session: ClientSession
): Promise<void> {
	assertMayBePublic(ticket);
	await SupportTopicModel.create(
		[
			{
				category: ticket.category,
				hidden: false,
				number: ticket.number,
				posts: [firstPost(ticket)],
				shared: true,
				ticketId: ticket._id,
				title: ticket.subject,
				userId: ticket.userId,
			},
		],
		{ session }
	);
}

/** Refuses a ticket that is about to be opened as public, before it is made. */
export async function assertCanOpenPublic(
	actor: Actor,
	body: { category: string; message: string }
): Promise<void> {
	assertMayBePublic({ category: body.category });
	await assertItemsShareable(actor.userId, body.message);
}

/** The ticket of `actor` with this number, or 404 for anyone else, staff too. */
async function ownTicket(
	number: number,
	actor: Actor,
	session: ClientSession
): Promise<TopicTicket> {
	const { records } = await storeOfNumber(number, session);
	const ticket = await records
		.findOne({ number, userId: actor.userId })
		.session(session)
		.lean<TopicTicket>();
	if (!ticket) {
		throw supportNotFound("This ticket does not exist.");
	}
	return ticket;
}

/** The chosen replies, oldest first; every one must be of this ticket. */
async function chosenPosts(
	ticket: TopicTicket,
	replyIds: readonly string[],
	session: ClientSession
) {
	const chosen = [...new Set(replyIds.map((id) => id.toLowerCase()))];
	if (chosen.length === 0) {
		return [];
	}
	const replies = await SupportReplyModel.find({
		_id: { $in: chosen },
		ticketId: ticket._id,
	})
		.sort({ createdAt: 1, _id: 1 })
		.session(session)
		.lean();
	if (replies.length !== chosen.length) {
		throw new SupportError(
			400,
			"TOPIC_REPLY",
			"One of these replies is not part of this ticket."
		);
	}
	return replies.map((reply) =>
		toPost({
			createdAt: reply.createdAt,
			message: reply.message,
			replyId: reply._id,
			staff: reply.staff === true,
		})
	);
}

const staffSaidNo = () =>
	supportConflict("TOPIC_STAFF_PRIVATE", "Staff made this topic private.");

/**
 * The owner's yes: the ticket's own text and exactly these replies are public
 * from now on, whatever was before. The same call twice changes nothing.
 */
export async function publishTopic(
	number: number,
	actor: Actor,
	replyIds: readonly string[]
): Promise<TopicState> {
	// Two first clicks at once: the second finds the topic of the first.
	return await retryOnDuplicate(() =>
		withTransaction(async (session) => {
			const ticket = await ownTicket(number, actor, session);
			assertMayBePublic(ticket);
			const posts = [
				firstPost(ticket),
				...(await chosenPosts(ticket, replyIds, session)),
			];
			const before = await SupportTopicModel.findOne({ ticketId: ticket._id })
				.session(session)
				.lean();
			if (before && before.hidden !== false) {
				throw staffSaidNo();
			}
			await assertItemsShareable(
				actor.userId,
				wordsOf(posts),
				wordsOf(before?.posts ?? [])
			);
			const now = {
				category: ticket.category,
				posts,
				shared: true,
				title: ticket.subject,
			};
			if (!before) {
				await SupportTopicModel.create(
					[
						{
							...now,
							hidden: false,
							number: ticket.number,
							ticketId: ticket._id,
							userId: ticket.userId,
						},
					],
					{ session }
				);
				return topicState({ hidden: false, number, shared: true });
			}
			// `hidden` again in the filter: staff may take it back meanwhile.
			const saved = await SupportTopicModel.findOneAndUpdate(
				{ _id: before._id, hidden: false },
				{ $set: now },
				{ returnDocument: "after", session }
			).lean();
			if (!saved) {
				throw staffSaidNo();
			}
			return topicState(saved);
		})
	);
}

/**
 * The owner takes a topic back. Works on the topic alone, so also when its
 * ticket is long gone, and while staff keep it private.
 */
export async function withdrawTopic(
	number: number,
	actor: Actor
): Promise<TopicState> {
	const saved = await SupportTopicModel.findOneAndUpdate(
		{ number, userId: actor.userId },
		{ $set: { shared: false } },
		{ returnDocument: "after" }
	).lean();
	if (!saved) {
		throw supportNotFound("This topic does not exist.");
	}
	return topicState(saved);
}

const STAFF_CHANGES: Readonly<
	Record<
		TopicStaffAction,
		{
			change: { hidden: boolean } | { locked: boolean };
			log: string;
			notice: Pick<SupportNotification, "title" | "type"> & { text: string };
		}
	>
> = {
	hide: {
		change: { hidden: true },
		log: "made private",
		notice: {
			text: "was made private by staff",
			title: "Topic Made Private",
			type: "support.topic.hidden",
		},
	},
	lock: {
		change: { locked: true },
		log: "locked",
		notice: {
			text: "was locked by staff",
			title: "Topic Locked",
			type: "support.topic.locked",
		},
	},
	show: {
		change: { hidden: false },
		log: "allowed again",
		notice: {
			text: "was allowed again by staff",
			title: "Topic Allowed Again",
			type: "support.topic.shown",
		},
	},
	unlock: {
		change: { locked: false },
		log: "unlocked",
		notice: {
			text: "is open for comments again",
			title: "Topic Unlocked",
			type: "support.topic.unlocked",
		},
	},
};

/**
 * Staff make a topic private, allow it again, lock or unlock it. They can
 * never make one public: allowing again only removes their own "no", and a
 * topic its owner took back stays private. Doing it twice changes nothing.
 */
export async function moderateTopic(
	number: number,
	actor: Actor,
	action: TopicStaffAction
): Promise<TopicState> {
	const { change, log, notice } = STAFF_CHANGES[action];
	return await withTransaction(async (session) => {
		const before = await SupportTopicModel.findOne({ number })
			.session(session)
			.lean();
		if (!before) {
			throw supportNotFound("This topic does not exist.");
		}
		const [[field, value]] = Object.entries(change) as [
			["hidden" | "locked", boolean],
		];
		if (before[field] === value) {
			return topicState(before);
		}
		await SupportTopicModel.updateOne(
			{ _id: before._id },
			{ $set: change },
			{ session }
		);
		const staff: StaffActor = {
			id: actor.userId,
			name: actor.name,
			steamId: actor.steamId ?? null,
		};
		await logStaffAction(staff, `${log} public support topic #${number}`, {
			session,
		});
		// The number only: a notice never repeats what the ticket says.
		if (String(before.userId) !== actor.userId) {
			await notifyUser(
				before.userId,
				{
					href: `/support/topics/${number}`,
					message: `Your support topic #${number} ${notice.text}.`,
					ref: number,
					title: notice.title,
					type: notice.type,
				},
				session
			);
		}
		return topicState({ ...before, ...change });
	});
}

/** The public side of a ticket, as its own page shows it to owner and staff. */
export async function ticketTopic(
	ticket: Pick<TopicTicket, "_id" | "category" | "ref">
): Promise<TicketTopic | null> {
	const allowed = mayBePublic(ticket);
	const topic = await SupportTopicModel.findOne(
		{ ticketId: ticket._id },
		{ hidden: 1, locked: 1, number: 1, "posts.replyId": 1, shared: 1 }
	).lean();
	if (!(allowed || topic)) {
		return null;
	}
	return {
		canPublish: allowed && topic?.hidden !== true,
		current: topic
			? {
					...topicState(topic),
					replyIds: topic.posts.flatMap((post) =>
						post.replyId ? [String(post.replyId)] : []
					),
				}
			: null,
	};
}
