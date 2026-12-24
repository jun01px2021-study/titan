// Test data of likes and comments that arrive while the page is open (#1567)
// for the Web shots workflow, the set "live-counts" of web-shots-fixtures.mjs.
// Use it with a page of posts such as /activity and the option "video". The
// posts are the live ones. Their counts are the live counts plus one made-up
// like and comment for every ten seconds, in this browser only. The first
// answer waits until the first ten seconds are over, so the page shows its
// loaded numbers first and then rolls. A post scrolled to later, or scrolled
// back to after ten seconds, rolls as it comes on screen.

const EVERY_MS = 10_000;

export const liveCounts = () => {
	let first = 0;
	return {
		reads: {
			"/api/social/counts": async (live) => {
				first ||= Date.now();
				const left = first + EVERY_MS - Date.now();
				if (left > 0) {
					await new Promise((done) => {
						setTimeout(done, left);
					});
				}
				const more = Math.floor((Date.now() - first) / EVERY_MS);
				return {
					...live,
					items: (live.items ?? []).map((item) => ({
						...item,
						commentCount: item.commentCount + more,
						likeCount: item.likeCount + more,
					})),
				};
			},
		},
		writes: [],
	};
};
