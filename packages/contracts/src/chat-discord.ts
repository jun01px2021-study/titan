// Lines in Global that come from the Discord chat channel (titantf/titan#194).
// A writer who linked their titan account is an ordinary author, unless they
// turned that off or their profile is private (titantf/titan#2003). Anyone else
// has an author id of this form: not a player, so no profile, level or picture
// belongs to it, only the name and username they use in Discord.

/** Author id of a Discord member who is not shown as a player: "discord:<hash>". */
export const DISCORD_AUTHOR_PREFIX = "discord:";

/** Whether an author's `steamId` is one of those (no profile to open). */
export const isDiscordAuthor = (steamId: string): boolean =>
	steamId.startsWith(DISCORD_AUTHOR_PREFIX);

/**
 * Whether the owner of a Discord link shows as their titan player in chat: yes
 * until they turn it off, with the switch in Settings > Connections or with
 * `/sharing`. The rank lookups of the bot stay opt-in. The caller checks for a
 * private profile, which never shows.
 */
export const showsInChat = (link: {
	shareRank?: boolean | null;
	showInChat?: boolean | null;
}): boolean => link.showInChat ?? link.shareRank !== false;
