// Social limits without zod, for client bundles (`@hype/contracts/social`
// re-exports them next to its schemas).

export const POST_MAX_LENGTH = 5000;
export const COMMENT_MAX_LENGTH = 2000;

/** The most SteamID64s one `GET /api/social/levels` takes. */
export const LEVEL_TAGS_MAX = 100;

/** The most posts and comments one `GET /api/social/counts` takes. */
export const POST_COUNTS_MAX = 50;

/** The most SteamID64s one `GET /api/social/players` takes. */
export const PLAYER_CARDS_MAX = 100;

/** What a highlight of your own post costs (#345), and how long it lasts. */
export const POST_HIGHLIGHT_GEMS = 1000;
export const POST_HIGHLIGHT_HOURS = 24;

/**
 * Who a post is for, as the post window asks it: everyone, only the members
 * of the writer's guild, or everyone but shown on the guild page as well.
 */
export const POST_AUDIENCES = ["public", "guild", "guild-public"] as const;
export type PostAudience = (typeof POST_AUDIENCES)[number];

/**
 * Who may reply to and quote a post (#788): anyone, the author's followers,
 * profiles the author follows, the author's friends (they follow each other),
 * members of the author's guild (#1752), or profiles the post mentions.
 */
export const REPLY_AUDIENCES = [
	"anyone",
	"followers",
	"following",
	"friends",
	"guild",
	"mentioned",
] as const;
export type ReplyAudience = (typeof REPLY_AUDIENCES)[number];

/** The writer's own drafts (#240; shapes in ./post-drafts). */
export const POST_DRAFTS_PATH = "/api/social/drafts";

/** What a draft becomes: a post, a forum thread, or a comment or reply. */
export const DRAFT_KINDS = ["post", "thread", "comment"] as const;
export type DraftKind = (typeof DRAFT_KINDS)[number];

/** The most drafts of posts and threads one player keeps. */
export const POST_DRAFT_MAX = 100;

/** The most half-written comments one player keeps; the oldest one goes. */
export const COMMENT_DRAFT_MAX = 200;

/** As long as the longest text of the site, a forum thread. */
export const DRAFT_TEXT_MAX = 30_000;

/** The title, tags and poll of a forum thread that is being written. */
export interface ThreadDraftPart {
	locked: boolean;
	pinned: boolean;
	poll: { length: number; options: string[]; question: string } | null;
	tagIds: string[];
	title: string;
}

/** Whether there is anything in it to keep. */
export const hasDraftContent = ({
	pictures,
	text,
	thread,
}: {
	pictures: readonly string[];
	text: string;
	thread: ThreadDraftPart | null;
}): boolean =>
	pictures.length > 0 ||
	[
		text,
		thread?.title ?? "",
		thread?.poll?.question ?? "",
		...(thread?.poll?.options ?? []),
	].some((words) => words.trim() !== "");

/** The most pictures in one draft, as many as the post window takes. */
export const POST_DRAFT_PICTURES_MAX = 10;
