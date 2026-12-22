"use client";

import { isTitleItemType } from "@hype/contracts/player-titles";
import { ArrowDownIcon } from "lucide-react";

import { useMe } from "@/hooks/use-me";

import { PaintedText } from "./paint-swatch";

/** TF2's chat: the panel, a BLU name and the cream message text. */
const PANEL = "#1a1612";
const BLU_NAME = "#99ccff";
const CHAT_TEXT = "#fbeccb";
const CAPTION = "#a59a86";

function ChatLine({
	caption,
	name,
	spec,
	title,
	words,
}: {
	caption: string;
	name: string;
	spec: string;
	title: boolean;
	words: string;
}) {
	const painted = (
		<PaintedText className="font-semibold" spec={spec}>
			{words}
		</PaintedText>
	);
	return (
		<div className="grid gap-0.5">
			<span
				className="font-medium text-[0.65rem] uppercase tracking-wider"
				style={{ color: CAPTION }}
			>
				{caption}
			</span>
			<p
				className="truncate text-[0.95rem] leading-snug"
				style={{ color: CHAT_TEXT }}
			>
				{title ? null : <>{painted} </>}
				<span className="font-semibold" style={{ color: BLU_NAME }}>
					{name}
				</span>
				{title ? <> {painted}</> : null}
				<span> : gg</span>
			</p>
		</div>
	);
}

/**
 * The live preview of a paint (#1357): the chosen name tag or title as the
 * game's chat shows it beside the player's own name, now and painted. A
 * name tag sits before the name, a title after it.
 */
export function PaintPreview({
	type,
	words,
	before,
	after,
}: {
	/** The item type of the copy being painted. */
	type: string;
	/** Its words: "Esquire". */
	words: string;
	/** Its colour now: its own, or the paint it has. */
	before: string;
	/** The paint it gets. */
	after: string;
}) {
	const { data: me } = useMe();
	const name = me?.user.name || "You";
	const title = isTitleItemType(type);
	return (
		<div
			className="grid gap-2 rounded-lg p-3 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.06)]"
			style={{ backgroundColor: PANEL }}
		>
			<ChatLine
				caption="Now"
				name={name}
				spec={before}
				title={title}
				words={words}
			/>
			<ArrowDownIcon
				aria-hidden
				className="size-3.5"
				style={{ color: CAPTION }}
			/>
			<ChatLine
				caption="Painted"
				name={name}
				spec={after}
				title={title}
				words={words}
			/>
		</div>
	);
}
