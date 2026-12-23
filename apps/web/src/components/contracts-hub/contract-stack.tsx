"use client";

import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";

import { ringOffset } from "@/components/social/photo-stack/stack-geometry";
import {
	type PlaceSlot,
	useStackTurn,
} from "@/components/social/photo-stack/stack-turn";

/** How far a card sits from the one before it, in card widths. */
const STEP = 0.62;
/** Cards further from the front than this are not drawn. */
const REACH = 2.5;
/** What a drag never starts on: the card's own controls. */
const CONTROLS = "button,a,input,[role=dialog]";

function slotStyle(index: number, turn: number, count: number): CSSProperties {
	const offset = ringOffset(index, turn, count);
	const away = Math.abs(offset);
	// A card that goes round the back fades out before it changes sides.
	const opacity =
		count > 2 ? Math.max(0, Math.min(1, (count / 2 - away) * 2)) : 1;
	return {
		// Only what is on the card fades: its ground hides the cards behind it.
		"--fade": Math.max(0.2, 1 - 0.3 * away).toFixed(2),
		opacity,
		transform: `translateX(${(offset * STEP * 100).toFixed(2)}%) scale(${(1 - 0.14 * Math.min(away, REACH)).toFixed(4)})`,
		visibility: away > REACH || opacity === 0 ? "hidden" : "visible",
		zIndex: Math.round(100 - away * 10),
	} as CSSProperties;
}

const place: PlaceSlot = (el, index, turn, count) => {
	const style: CSSProperties & { "--fade"?: string } = slotStyle(
		index,
		turn,
		count
	);
	el.style.setProperty("--fade", style["--fade"] ?? "1");
	el.style.opacity = String(style.opacity);
	el.style.transform = String(style.transform);
	el.style.visibility = String(style.visibility);
	el.style.zIndex = String(style.zIndex);
};

export interface StackCard {
	card: ReactNode;
	id: string;
	name: string;
}

/**
 * Contracts as a stack (#990): one card in front, the next ones behind it to
 * both sides. Swipe, drag, the arrow keys, the two buttons or a tap on a card
 * behind turn it. Only the card in front can be used. It sets the height, and
 * the cards behind it take that height, so a short contract has no gap below.
 * The buttons are above the stack: they stay in place when the height changes.
 */
export function ContractStack({
	cards,
	label,
}: {
	cards: readonly StackCard[];
	label: string;
}) {
	const count = cards.length;
	const { front, held, pointer, root, slotRef, step, turnByKey } = useStackTurn(
		{ count, ignore: CONTROLS, place }
	);
	const name = cards[front]?.name ?? "";
	return (
		<div className="space-y-3">
			{count > 1 ? (
				<div className="flex items-center justify-center gap-3">
					<Button
						aria-label="Previous contract"
						onClick={() => step(-1)}
						size="icon"
						variant="outline"
					>
						<ChevronLeftIcon />
					</Button>
					<p
						className="min-w-16 text-center text-muted-foreground text-sm tabular-nums"
						role="status"
					>
						<span className="sr-only">{name}, </span>
						{front + 1} of {count}
					</p>
					<Button
						aria-label="Next contract"
						onClick={() => step(1)}
						size="icon"
						variant="outline"
					>
						<ChevronRightIcon />
					</Button>
				</div>
			) : null}
			{/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: the arrow keys and a drag turn the stack; the two buttons do the same */}
			{/* biome-ignore lint/a11y/useSemanticElements: a fieldset is a form's; this is a carousel */}
			<div
				aria-label={label}
				aria-roledescription="carousel"
				className={cn(
					"relative touch-pan-y overflow-x-clip rounded-2xl py-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring",
					count > 1 && (held ? "cursor-grabbing select-none" : "cursor-grab")
				)}
				onKeyDown={(event) => {
					// The keys of a control inside a card stay the control's.
					if (event.target === event.currentTarget) {
						turnByKey(event);
					}
				}}
				ref={root}
				role="group"
				// biome-ignore lint/a11y/noNoninteractiveTabindex: the arrow keys turn the stack
				tabIndex={0}
				{...pointer}
			>
				{cards.map(({ card, id }, index) => (
					<div
						className={cn(
							"mx-auto flex w-[min(21rem,82%)] rounded-2xl bg-background",
							index === front
								? "relative"
								: "absolute inset-x-0 inset-y-2 overflow-hidden"
						)}
						data-photo-index={index}
						key={id}
						ref={slotRef(index)}
						style={slotStyle(index, 0, count)}
					>
						<div
							className="flex w-full opacity-(--fade) [&>article]:w-full"
							inert={index !== front}
						>
							{card}
						</div>
					</div>
				))}
			</div>
		</div>
	);
}
