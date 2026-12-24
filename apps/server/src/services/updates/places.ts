// Where an update shows (#1962): the list on the site and the games.

import type {
	UpdateSourceKind,
	UpdateType,
} from "@hype/contracts/updates-limits";

const WEB_LINK_RE = /^https?:\/\//;

/**
 * The link of an update, or null. The old in-game news could hold a command
 * there (`sm_hop`), which is no address.
 */
export const webLink = (link: string | null | undefined): string | null =>
	link && WEB_LINK_RE.test(link) ? link : null;

/** What every game server shows in `!news` right now. */
export const inGameNow = (now: Date) => ({
	"game.endsAt": { $gt: now },
	"game.startsAt": { $lte: now },
	hidden: { $ne: true },
});

const OWN_PAGE_KINDS: UpdateSourceKind[] = [
	"hype-blog",
	"hype-events",
	"hype-pages",
];
const OWN_PAGE_TYPES: UpdateType[] = ["blog", "event"];

/** Leaves out the blog posts and events, which have their own pages. */
export const NOT_OWN_PAGE = {
	$nor: [
		{
			"source.kind": { $in: OWN_PAGE_KINDS },
			type: { $in: OWN_PAGE_TYPES },
		},
	],
};

/** What the Updates list on the site leaves out: also what staff keep off it. */
export const LISTED = {
	...NOT_OWN_PAGE,
	"shows.site": { $ne: false },
};
