"use client";

/*
 * Two to six pictures on a ring: the front one the full width of the post, the
 * others behind it, smaller and higher. A drag, a flick, the arrow keys or the
 * arrows on hover turn it; a click on a picture behind the front one brings it
 * round; a click on the front one opens the viewer. Ported from
 * Update Night's attachment carousel (Bencho's Carousel block, MIT, Lorenzo
 * Cabra, see LICENSE in this folder). The cards stand straight: no tilt and
 * no drift.
 * The turning itself is stack-turn.ts, shared with the contracts stack.
 */

import { ChevronLeft, ChevronRight } from "lucide-react";
import type { KeyboardEvent } from "react";

import { StackCard } from "./stack-card";
import { type StackPhoto, slotTransform, spotOf } from "./stack-geometry";
import { type PlaceSlot, useStackTurn } from "./stack-turn";

const placePicture: PlaceSlot = (el, index, turn, count) => {
	const spot = spotOf(index, turn, count);
	el.style.transform = slotTransform(spot);
	el.style.zIndex = String(spot.z);
};

export function StackRing({
	eager = false,
	label,
	more = 0,
	onBroken,
	onMeasure,
	onOpen,
	photos,
	ratios,
}: {
	/** Load the front picture at once. */
	eager?: boolean;
	/** Names the group for screen readers. */
	label: string;
	/** Pictures past the ring, opened from the viewer. */
	more?: number;
	onBroken?: (id: string) => void;
	onMeasure?: (id: string, ratio: number) => void;
	/** The front picture was clicked or Enter was pressed on it. */
	onOpen: (index: number) => void;
	photos: StackPhoto[];
	/** Each picture's own shape, in the same order. */
	ratios: number[];
}) {
	const count = photos.length;
	const { front, held, pointer, root, slotRef, step, turnByKey } = useStackTurn(
		{ count, onFront: onOpen, place: placePicture }
	);

	function key(event: KeyboardEvent<HTMLDivElement>) {
		if (event.key === "Enter" || event.key === " ") {
			event.preventDefault();
			onOpen(front);
			return;
		}
		turnByKey(event);
	}

	return (
		<div className="ps-ring" ref={root}>
			{/* biome-ignore lint/a11y/useSemanticElements lint/a11y/noNoninteractiveElementInteractions: the WAI-ARIA carousel pattern, a group of pictures that the arrow keys and a drag turn */}
			<div
				aria-label={label}
				aria-roledescription="carousel"
				className="ps-track"
				data-held={held}
				onKeyDown={key}
				role="group"
				// biome-ignore lint/a11y/noNoninteractiveTabindex: the stack takes the focus so the arrow keys can turn it
				tabIndex={0}
				{...pointer}
			>
				{photos.map((photo, index) => {
					// The resting place before any turn, so the server draws the
					// ring the way the browser will. Later turns write the node.
					const spot = spotOf(index, 0, count);
					return (
						// biome-ignore lint/a11y/useSemanticElements: one slide of the carousel pattern
						<div
							aria-label={`${index + 1} of ${count}`}
							aria-roledescription="slide"
							className="ps-slot"
							data-photo-index={index}
							key={photo.id}
							ref={slotRef(index)}
							role="group"
							style={{ transform: slotTransform(spot), zIndex: spot.z }}
						>
							<StackCard
								eager={eager && index === 0}
								onBroken={() => onBroken?.(photo.id)}
								onMeasure={(ratio) => onMeasure?.(photo.id, ratio)}
								photo={photo}
								ratio={ratios[index] ?? 1}
							/>
						</div>
					);
				})}
			</div>
			{/* Pointer shortcuts on a desktop; the keyboard has the arrow keys. */}
			<button
				aria-label="Previous picture"
				className="ps-arrow"
				data-side="previous"
				onClick={() => step(-1)}
				tabIndex={-1}
				type="button"
			>
				<ChevronLeft aria-hidden="true" className="size-4" />
			</button>
			<button
				aria-label="Next picture"
				className="ps-arrow"
				data-side="next"
				onClick={() => step(1)}
				tabIndex={-1}
				type="button"
			>
				<ChevronRight aria-hidden="true" className="size-4" />
			</button>
			<div className="ps-foot">
				<div aria-hidden="true" className="ps-dots">
					{photos.map((photo, index) => (
						<span
							className="ps-dot"
							data-current={index === front}
							key={photo.id}
						/>
					))}
				</div>
				{more > 0 ? (
					<button
						className="ps-more"
						onClick={() => onOpen(count)}
						type="button"
					>
						+{more}
						<span className="sr-only"> more pictures</span>
					</button>
				) : null}
			</div>
			<p aria-live="polite" className="sr-only" role="status">
				Picture {front + 1} of {count}
			</p>
		</div>
	);
}
