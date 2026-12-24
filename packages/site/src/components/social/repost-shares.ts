// What the repost button knows and offers (#789). No React: the button, its
// menu and the loaded feeds all count the same way.
import type { PostShares, RepostResult } from "@hype/contracts/social";
import { formatNumberFull } from "@/lib/format";
import type { FeedPost } from "./types";

/** How often a post was passed on, and whether the viewer reposted it. */
export type Shares = Pick<
	PostShares<FeedPost>,
	"quoteCount" | "repostCount" | "reposted"
>;

export const sharesOf = (post: FeedPost): Shares => ({
	quoteCount: post.quoteCount ?? 0,
	repostCount: post.repostCount ?? 0,
	reposted: post.reposted ?? false,
});

export const sameShares = (a: Shares, b: Shares): boolean =>
	a.quoteCount === b.quoteCount &&
	a.repostCount === b.repostCount &&
	a.reposted === b.reposted;

/**
 * Whether the post gets the button at all. A post for a few readers stays
 * where it was written, but the viewer can always take their own repost back.
 */
export function offersRepost(post: FeedPost): boolean {
	if (post.canShare === undefined || post.deleted !== 0) {
		return false;
	}
	return (
		post.reposted === true ||
		!(
			post.guild?.only ||
			post.guestbook ||
			post.page ||
			post.kind === "page" ||
			post.kind === "patch"
		)
	);
}

/** The counts right after a press, before the server answers. */
export function pressed(shares: Shares, reposted: boolean): Shares {
	if (shares.reposted === reposted) {
		return shares;
	}
	const step = reposted ? 1 : -1;
	return {
		...shares,
		repostCount: Math.max(0, shares.repostCount + step),
		reposted,
	};
}

/** The server's answer, with the quotes it says nothing about. */
export const answered = (shares: Shares, result: RepostResult): Shares => ({
	...shares,
	repostCount: result.repostCount,
	reposted: result.reposted,
});

const counted = (n: number, one: string) =>
	n > 0 ? [`${formatNumberFull(n)} ${n === 1 ? one : `${one}s`}`] : [];

/** The button's name: "Repost, 3 reposts, 1 quote". */
export const sharesLabel = (shares: Shares): string =>
	[
		shares.reposted ? "Reposted" : "Repost",
		...counted(shares.repostCount, "repost"),
		...counted(shares.quoteCount, "quote"),
	].join(", ");
