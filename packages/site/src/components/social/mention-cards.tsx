"use client";

import {
	type CSSProperties,
	type ReactNode,
	type RefObject,
	useEffect,
	useState,
} from "react";
import { createPortal } from "react-dom";

import { smallAvatar } from "@/lib/avatar";
import { readableColor } from "@/lib/name-color";

import { PlayerLink } from "./profile-hover";

/** The player of a mention link: `/u/<id>`, or the forum's `/profiles/<id>`. */
const PROFILE_RE = /^\/(?:u|profiles)\/(7656\d{13})$/u;
const HTTPS_RE = /^https:\/\//u;
const COLOR_RE = /^[0-9a-f]{6}$/iu;

interface MentionSlot {
	/** Their picture now (`data-avatar`, #1046). */
	avatar?: string;
	/** Their Titan+ name colour (`data-color`, #1046). */
	color?: string;
	key: number;
	slot: HTMLElement;
	steamId: string;
	text: string;
}

/** The pill in the player's Titan+ colour, readable in both themes. */
const pillStyle = (color?: string): CSSProperties | undefined => {
	const readable = color ? readableColor(color) : undefined;
	return readable
		? ({ "--mention-color": readable } as CSSProperties)
		: undefined;
};

/** A mention link's slot, or nothing when it does not point at a player. */
function readSlot(link: HTMLElement, key: number): MentionSlot | undefined {
	const steamId = PROFILE_RE.exec(link.getAttribute("href") ?? "")?.[1];
	if (!steamId) {
		return;
	}
	const slot = document.createElement("span");
	link.replaceWith(slot);
	const avatar = link.dataset.avatar ?? "";
	const color = link.dataset.color ?? "";
	return {
		avatar: HTTPS_RE.test(avatar) ? avatar : undefined,
		color: COLOR_RE.test(color) ? color : undefined,
		key,
		slot,
		steamId,
		text: link.textContent ?? "",
	};
}

/** The player's small picture at the start of the pill. */
function MentionFace({ src }: { src: string }) {
	return (
		// biome-ignore lint/performance/noImgElement: a Steam picture inside text; no next/image loader
		// biome-ignore lint/correctness/useImageSize: sized by the pill's font (1.15em)
		<img
			alt=""
			className="mention-face"
			decoding="async"
			loading="lazy"
			src={src}
		/>
	);
}
/**
 * The @mentions in server HTML (`a.mention`, #770) as the site's player
 * links: pointing at one shows the player's card, as their name does
 * anywhere else, and a tap on a phone opens their profile sheet (#1224).
 * Each pill shows the player's picture and their Titan+ colour (#1046), as
 * the server read them with the page. Each link gives its place to a slot
 * the player link is drawn in, linking to `/u/<id>`. Render what this
 * returns next to the HTML.
 */
export function useMentionCards(
	ref: RefObject<HTMLElement | null>,
	html: string
): ReactNode {
	const [slots, setSlots] = useState<MentionSlot[]>([]);
	useEffect(() => {
		const root = ref.current;
		const found: MentionSlot[] = [];
		if (root && html.includes("mention")) {
			for (const link of root.querySelectorAll<HTMLElement>("a.mention")) {
				const mention = readSlot(link, found.length);
				if (mention) {
					found.push(mention);
				}
			}
		}
		setSlots(found);
	}, [ref, html]);
	return slots.map((mention) => {
		const face = smallAvatar(mention.avatar);
		return createPortal(
			<PlayerLink
				className={mention.color ? "mention mention-plus" : "mention"}
				steamId={mention.steamId}
				style={pillStyle(mention.color)}
				tapOpensCard
			>
				{face ? <MentionFace src={face} /> : null}
				{mention.text}
			</PlayerLink>,
			mention.slot,
			String(mention.key)
		);
	});
}
