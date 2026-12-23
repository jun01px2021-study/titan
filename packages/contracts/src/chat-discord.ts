// Lines in Global that come from the Discord chat channel (titantf/titan#194).
// A writer who shares their linked titan account is an ordinary author. Anyone
// else has an author id of this form: not a player, so no profile, level or
// picture belongs to it, only the name they use in Discord.

/** Author id of a Discord member who is not shown as a player: "discord:<hash>". */
export const DISCORD_AUTHOR_PREFIX = "discord:";

/** Whether an author's `steamId` is one of those (no profile to open). */
export const isDiscordAuthor = (steamId: string): boolean =>
	steamId.startsWith(DISCORD_AUTHOR_PREFIX);
