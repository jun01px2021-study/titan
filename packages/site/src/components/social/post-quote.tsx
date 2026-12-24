"use client";

import dynamic from "next/dynamic";
import type { FeedPost } from "./types";

/* Only a quote draws the card, so it is a chunk of its own. */
const QuotedPost = dynamic(
	() => import("./quoted-post").then((m) => m.QuotedPost),
	{ loading: () => <div aria-hidden="true" className="mt-2 h-24" /> }
);

/** Under the text of a quote (#789): the post it is about. */
export function PostQuote({ quote }: { quote: FeedPost["quote"] }) {
	return quote ? <QuotedPost className="mt-2" post={quote.post} /> : null;
}
