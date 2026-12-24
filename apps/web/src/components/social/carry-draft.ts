import { hasDraftContent } from "@hype/contracts/social-limits";

import type { DraftSession, DraftWords } from "@/lib/post-draft-session";

/**
 * Whether a draft is text and nothing else: a thread's title, tags or poll
 * and a post's pictures have no place in the other one.
 */
export function onlyText(
	{ text, thread }: Pick<DraftWords, "text" | "thread">,
	pictures: number
): boolean {
	return (
		text.trim() !== "" &&
		pictures === 0 &&
		!thread?.tagIds.length &&
		!hasDraftContent({ pictures: [], text: "", thread })
	);
}

/**
 * Moves the text of one of Home's boxes to the other (#529), when that is
 * all that was written and the other box is empty. Else both stay as they
 * are, each with its own draft.
 */
export function carryDraft(
	from: DraftSession,
	to: DraftSession,
	maxLength: number
) {
	const words = from.words();
	if (
		onlyText(words, from.pictures.get().length) &&
		words.text.length <= maxLength &&
		to.state().empty
	) {
		to.edit({ text: words.text });
		from.edit({ cardOff: null, text: "" });
	}
}
