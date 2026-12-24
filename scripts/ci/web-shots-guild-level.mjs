// Test data of a guild level (#245) for the Web shots workflow, the set
// "guild-level" of web-shots-fixtures.mjs: every guild on the page has the
// guild XP of a guild halfway through level 9, so the level card, the outlined
// tag, the gold banner trim and the next rewards show. The page is made on the
// server, so the number is changed in the page itself.

/** Level 9 starts at 36,000 guild XP and takes 9,000. */
const GUILD_XP = 40_500;

const XP_FIELD = /(\\?"guildXp\\?":)\d+/g;

export const guildLevel = () => ({
	pages: [
		(html) => html.replaceAll(XP_FIELD, (_, field) => `${field}${GUILD_XP}`),
	],
	reads: {},
	writes: [],
});
