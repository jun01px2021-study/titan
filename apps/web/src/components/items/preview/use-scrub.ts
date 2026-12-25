"use client";

// Press, drag and keys that jump a sound to a spot on its waveform (issue
// #974), for the item sound player (sound-scrubber.tsx) and a Workshop sound
// (workshop/designer/audio-block.tsx, #2018). The playhead follows the drag
// (mouse, touch or pen) and the sound goes on from where it is let go.
// Focused, Left and Right jump `step` seconds, Home and End to the start and
// the end, and Space plays or pauses.
import { type KeyboardEvent, type PointerEvent, useRef, useState } from "react";

/** How far Left and Right jump, in seconds. */
const SEEK_STEP = 5;

export const clock = (seconds: number) => {
	const s = Math.max(0, Math.round(seconds));
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** The share 0..1 of the width a pointer is at. */
function shareAt(event: PointerEvent<HTMLElement>): number {
	const rect = event.currentTarget.getBoundingClientRect();
	if (rect.width <= 0) {
		return 0;
	}
	return Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
}

export interface ScrubOptions {
	/** Seconds; 0 while the sound is not loaded, which disables it. */
	duration: number;
	label: string;
	/** A jump to `seconds`; `via`: a press or drag, or a key. */
	onSeek: (seconds: number, via: "key" | "pointer") => void;
	onTogglePlay: () => void;
	/** Seconds in that show as played: where it plays or was paused, else null. */
	position: number | null;
	step?: number;
}

/** `props` go on the element that shows the waveform: it becomes a slider. */
export function useScrub({
	duration,
	label,
	onSeek,
	onTogglePlay,
	position,
	step = SEEK_STEP,
}: ScrubOptions) {
	/** Seconds the drag is at, while the pointer is down. */
	const [dragAt, setDragAt] = useState<number | null>(null);
	const held = useRef(false);
	const disabled = duration <= 0;
	const at = dragAt ?? position ?? 0;

	const onPointerDown = (event: PointerEvent<HTMLElement>) => {
		if (disabled || event.button !== 0) {
			return;
		}
		held.current = true;
		event.currentTarget.setPointerCapture(event.pointerId);
		setDragAt(shareAt(event) * duration);
	};

	const onPointerMove = (event: PointerEvent<HTMLElement>) => {
		if (held.current) {
			setDragAt(shareAt(event) * duration);
		}
	};

	const onPointerUp = (event: PointerEvent<HTMLElement>) => {
		if (!held.current) {
			return;
		}
		held.current = false;
		if (event.currentTarget.hasPointerCapture(event.pointerId)) {
			event.currentTarget.releasePointerCapture(event.pointerId);
		}
		setDragAt(null);
		onSeek(shareAt(event) * duration, "pointer");
	};

	const onPointerCancel = () => {
		held.current = false;
		setDragAt(null);
	};

	const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
		if (event.key === " ") {
			event.preventDefault();
			onTogglePlay();
			return;
		}
		if (disabled) {
			return;
		}
		const jumps: Record<string, number> = {
			ArrowDown: at - step,
			ArrowLeft: at - step,
			ArrowRight: at + step,
			ArrowUp: at + step,
			End: duration,
			Home: 0,
		};
		const target = jumps[event.key];
		if (target === undefined) {
			return;
		}
		event.preventDefault();
		onSeek(Math.min(duration, Math.max(0, target)), "key");
	};

	return {
		at,
		disabled,
		dragAt,
		props: {
			"aria-disabled": disabled,
			"aria-label": label,
			"aria-valuemax": Math.round(duration),
			"aria-valuemin": 0,
			"aria-valuenow": Math.round(at),
			"aria-valuetext": `${clock(at)} of ${clock(duration)}`,
			onKeyDown,
			onPointerCancel,
			onPointerDown,
			onPointerMove,
			onPointerUp,
			role: "slider",
			tabIndex: disabled ? -1 : 0,
		},
	};
}
