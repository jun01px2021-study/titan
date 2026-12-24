"use client";

import {
	type KeyboardEvent,
	type PointerEvent,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";

import { dragWidth, type ResizeBounds, widthForKey } from "../lib/resize";

/** A press that moves less than this is a click, not a drag. */
const SLOP_PX = 3;
/** A finger is never that still. */
const TOUCH_SLOP_PX = 10;
/** Two taps this close together are a double tap. */
const DOUBLE_TAP_MS = 350;

interface Drag {
	/** The width the pointer asks for; null until it left the slop. */
	lastWidth: number | null;
	startWidth: number;
	startX: number;
}

export interface ResizeHandleHandlers {
	onDoubleClick: () => void;
	onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
	onLostPointerCapture: () => void;
	onPointerDown: (event: PointerEvent<HTMLElement>) => void;
	onPointerMove: (event: PointerEvent<HTMLElement>) => void;
	onPointerUp: (event: PointerEvent<HTMLElement>) => void;
}

/**
 * Drag, keyboard and double-click handling for the handle on a pane's right
 * edge (components/resize-handle.tsx). The page owns the width: `onResize`
 * follows the pointer, `onCommit` is the width to keep, `onReset` goes back
 * to the default. A pane with a `closed` width gets that one for a drag well
 * under its narrowest.
 */
export function useResizeHandle({
	measure,
	onCommit,
	onReset,
	onResize,
}: {
	/** The pane's width and limits at this moment. */
	measure: () => ResizeBounds;
	onCommit: (width: number) => void;
	onReset: () => void;
	onResize: (width: number) => void;
}): { dragging: boolean; handlers: ResizeHandleHandlers } {
	const [dragging, setDragging] = useState(false);
	const drag = useRef<Drag | null>(null);
	const lastTap = useRef(Number.NEGATIVE_INFINITY);

	// While dragging the whole window shows the resize cursor (globals.css), so
	// it does not flicker when the pointer runs ahead of the handle.
	useEffect(() => {
		if (!dragging) {
			return;
		}
		const root = document.documentElement;
		root.dataset.paneResizing = "";
		return () => {
			delete root.dataset.paneResizing;
		};
	}, [dragging]);

	const endDrag = useCallback(() => {
		const width = drag.current?.lastWidth ?? null;
		drag.current = null;
		setDragging(false);
		if (width !== null) {
			onCommit(width);
		}
	}, [onCommit]);

	return {
		dragging,
		handlers: {
			onDoubleClick: onReset,
			onKeyDown: (event) => {
				const next = widthForKey(event.key, event.shiftKey, measure());
				if (next === null) {
					return;
				}
				event.preventDefault();
				if (next === "reset") {
					onReset();
				} else {
					onCommit(next);
				}
			},
			onLostPointerCapture: endDrag,
			onPointerDown: (event) => {
				if (event.button !== 0 || !event.isPrimary) {
					return;
				}
				event.preventDefault();
				event.currentTarget.setPointerCapture(event.pointerId);
				drag.current = {
					lastWidth: null,
					startWidth: measure().width,
					startX: event.clientX,
				};
				setDragging(true);
			},
			onPointerMove: (event) => {
				const current = drag.current;
				if (!(current && event.isPrimary)) {
					return;
				}
				const moved = event.clientX - current.startX;
				const slop = event.pointerType === "mouse" ? SLOP_PX : TOUCH_SLOP_PX;
				if (current.lastWidth === null && Math.abs(moved) < slop) {
					return;
				}
				const next = dragWidth(current.startWidth + moved, measure());
				current.lastWidth = next;
				onResize(next);
			},
			onPointerUp: (event) => {
				if (!event.isPrimary) {
					return;
				}
				const tapped = drag.current?.lastWidth === null;
				if (event.currentTarget.hasPointerCapture(event.pointerId)) {
					event.currentTarget.releasePointerCapture(event.pointerId);
				}
				endDrag();
				// Touch browsers do not all send a double click for two taps.
				if (event.pointerType === "mouse") {
					return;
				}
				const again = event.timeStamp - lastTap.current < DOUBLE_TAP_MS;
				lastTap.current =
					tapped && !again ? event.timeStamp : Number.NEGATIVE_INFINITY;
				if (tapped && again) {
					onReset();
				}
			},
		},
	};
}
