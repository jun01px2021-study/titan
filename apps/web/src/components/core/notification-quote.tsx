"use client";

// The second line of a notification: a player's own words, with the site's
// emotes as pictures (#249).
import { type ReactNode, useMemo } from "react";

import { useEmotes } from "@/components/chat/emote-picker";
import { EmoteText, MAYBE_EMOTE_RE } from "@/components/chat/emote-text";

interface QuoteProps {
	/** Draws the text around the emotes (amounts, search words). */
	plain: (text: string) => ReactNode;
	text: string;
}

function QuoteWithEmotes({ plain, text }: QuoteProps) {
	const { data } = useEmotes();
	const emotes = useMemo(
		() =>
			Object.fromEntries(
				(data?.items ?? []).map(({ image, name }) => [
					name.toLowerCase(),
					image,
				])
			),
		[data]
	);
	return (
		<EmoteText
			emotes={emotes}
			imageClassName="size-4"
			plain={plain}
			text={text}
		/>
	);
}

/** The emotes are asked for only when the text may use one. */
export function NotificationQuote({ plain, text }: QuoteProps) {
	return MAYBE_EMOTE_RE.test(text) ? (
		<QuoteWithEmotes plain={plain} text={text} />
	) : (
		plain(text)
	);
}
