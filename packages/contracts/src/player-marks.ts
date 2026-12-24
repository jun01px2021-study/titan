// The marks beside every player name (#766): the Contributor mark and the
// guild tag with the guild's emblem. Carried on the shared player references
// (social AuthorSummary, ChatAuthor, ForumAuthor, stats PlayerRef) so no page
// fetches them per player. Pure types, no zod.
import type { GuildTagRef } from "./guilds";
import type { ContributorRepo } from "./linked-accounts";

/** A Contributor: their commits in public titantf repositories. */
export interface ContributorMark {
	repos: ContributorRepo[];
}

export interface PlayerMarkFields {
	/** The Contributor mark, null or absent for everyone else. */
	contributor?: ContributorMark | null;
	/** Their guild's tag, colour and emblem; null or absent outside a guild. */
	guild?: GuildTagRef | null;
	/** Titan+ of their own beside a staff badge (#1502); absent without. */
	plus?: boolean;
}
