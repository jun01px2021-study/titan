/**
 * Public support topics (#166): the part of a support ticket its owner chose
 * to show everyone, at /support/topics. Request and response shapes of
 * /api/support/topics, /api/support/tickets/:number/topic and
 * /api/support/admin/topics/:number. No zod here: client components import it.
 */
import type { PageResult } from "./pagination";
import type { Person } from "./support";

/**
 * The only ticket categories that can ever be public. Everything else stays
 * private for good: reports, appeals, applications, bugs and exploits, orders,
 * invoices, payments, and any category added later.
 */
export const PUBLIC_TOPIC_CATEGORIES = [
	"General",
	"Forum",
	"Website",
	"Servers",
	"Other",
] as const;
export type PublicTopicCategory = (typeof PUBLIC_TOPIC_CATEGORIES)[number];

/** Whether a ticket of this category may be made public by its owner. */
export const canBePublicTopic = (category: string): boolean =>
	(PUBLIC_TOPIC_CATEGORIES as readonly string[]).includes(category);

/** The most replies of a ticket one topic shows. */
export const TOPIC_REPLIES_MAX = 100;

/**
 * `public` everyone reads it; `withdrawn` its owner took it back; `hidden`
 * staff made it private, and only staff can allow it again. The last two are
 * read by its owner and staff only.
 */
export const TOPIC_VISIBILITIES = ["public", "withdrawn", "hidden"] as const;
export type TopicVisibility = (typeof TOPIC_VISIBILITIES)[number];

/** What staff can do with a topic (PATCH /api/support/admin/topics/:number). */
export const TOPIC_STAFF_ACTIONS = ["hide", "show", "lock", "unlock"] as const;
export type TopicStaffAction = (typeof TOPIC_STAFF_ACTIONS)[number];

/** PUT /api/support/tickets/:number/topic: the ticket's replies to show. */
export interface TopicPublishRequest {
	replyIds: string[];
}

/** Where a topic stands, after every change of it. */
export interface TopicState {
	locked: boolean;
	number: number;
	/**
	 * Its owner wants it public. While staff keep it private they may still
	 * say no, and it then stays private when staff allow it again.
	 */
	shared: boolean;
	visibility: TopicVisibility;
}

/** The public side of a ticket, for its owner and staff (`TicketThread.topic`). */
export interface TicketTopic {
	/** Its owner may make it public, or change what is public. */
	canPublish: boolean;
	/** Null: it never was public. */
	current: (TopicState & { replyIds: string[] }) | null;
}

export interface TopicListItem {
	/** A staff answer is among the public messages. */
	answered: boolean;
	author: Person;
	category: string;
	/** Comments of other players under it. */
	commentCount: number;
	/** When its owner made it public. */
	createdAt: string;
	locked: boolean;
	number: number;
	title: string;
}

/** GET /api/support/topics?q&category&page&limit */
export type TopicList = PageResult<TopicListItem>;

/** One public message. A staff answer never says who wrote it. */
export interface TopicPost {
	createdAt: string;
	html: string;
	staff: boolean;
}

/** GET /api/support/topics/:number */
export interface TopicDetail
	extends TopicState,
		Omit<TopicListItem, "commentCount"> {
	/** The start of the first message, as plain text. */
	excerpt: string;
	posts: TopicPost[];
}
