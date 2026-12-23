import { expect, test } from "bun:test";

import { withoutKind } from "./feed-hide";
import type { FeedPost } from "./types";

const post = (id: string, kind: string) => ({ id, kind }) as FeedPost;

test("a hidden kind leaves the pages, the rest stays in its order", () => {
	const data = {
		pageParams: [undefined, "next"],
		pages: [
			{
				items: [post("a", "user"), post("b", "safe_status")],
				nextCursor: "next",
				pinned: [post("p", "safe_status")],
			},
			{ items: [post("c", "safe_status"), post("d", "lfg")], nextCursor: null },
		],
	};
	const left = withoutKind(data, "safe_status");
	expect(left.pages.map(({ items }) => items.map(({ id }) => id))).toEqual([
		["a"],
		["d"],
	]);
	expect(left.pages[0]?.pinned).toEqual([]);
	expect(left.pages.map(({ nextCursor }) => nextCursor)).toEqual([
		"next",
		null,
	]);
	expect(left.pageParams).toEqual(data.pageParams);
});
