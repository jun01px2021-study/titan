"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { type PaneLimits, paneMaxFor, type ResizeBounds } from "../lib/resize";
import { useResizeHandle } from "./use-resize-handle";

/** The room inside `row`, which a percentage width counts from. */
function roomIn(row: Element): number {
	const style = getComputedStyle(row);
	return (
		row.clientWidth -
		Number.parseFloat(style.paddingLeft) -
		Number.parseFloat(style.paddingRight)
	);
}

/**
 * A pane that shares its parent's row with another one and is resized by a
 * ResizeHandle on its right edge. `width` is the player's saved choice, null
 * for the page's own CSS width; `onSave` keeps a new one. Put `paneRef` on
 * the pane, spread `handle` on the ResizeHandle and draw the pane at the
 * returned `width` (`paneWidthCss`).
 */
export function useResizablePane({
	limits,
	onSave,
	width,
}: {
	/** A constant: a new object on each render measures again. */
	limits: PaneLimits;
	onSave: (width: number | null) => void;
	width: number | null;
}) {
	const paneRef = useRef<HTMLElement>(null);
	/** The width under the pointer, not saved yet. */
	const [draft, setDraft] = useState<number | null>(null);
	/** What the handle tells a screen reader. */
	const [bounds, setBounds] = useState<ResizeBounds>({
		max: limits.max,
		min: limits.min,
		width: width ?? limits.min,
	});

	const measure = useCallback((): ResizeBounds => {
		const pane = paneRef.current;
		const row = pane?.parentElement;
		if (!(pane && row)) {
			return { max: limits.max, min: limits.min, width: limits.min };
		}
		return {
			max: paneMaxFor(roomIn(row), limits),
			min: limits.min,
			width: Math.round(pane.getBoundingClientRect().width),
		};
	}, [limits]);

	useEffect(() => {
		const pane = paneRef.current;
		const row = pane?.parentElement;
		if (!(pane && row)) {
			return;
		}
		const observer = new ResizeObserver(() => {
			const next = measure();
			setBounds((last) =>
				last.max === next.max && last.width === next.width ? last : next
			);
		});
		observer.observe(pane);
		observer.observe(row);
		return () => observer.disconnect();
	}, [measure]);

	const save = (next: number | null) => {
		setDraft(null);
		onSave(next);
	};
	const { dragging, handlers } = useResizeHandle({
		measure,
		onCommit: save,
		onReset: () => save(null),
		onResize: setDraft,
	});

	return {
		handle: {
			dragging,
			handlers,
			// The page's own width may be over the limit in a small window.
			max: Math.max(bounds.max, bounds.width),
			min: bounds.min,
			width: bounds.width,
		},
		paneRef,
		width: draft ?? width,
	};
}
