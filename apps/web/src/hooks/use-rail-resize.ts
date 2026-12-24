"use client";

import { useResizeHandle } from "@hype/ui/hooks/use-resize-handle";
import { paneMaxFor, type ResizeBounds } from "@hype/ui/lib/resize";
import { useEffect, useState } from "react";

import { setRailKeptOpen } from "@/hooks/use-rail-kept-open";
import { setRailWidth } from "@/hooks/use-rail-width";
import { isRailClosed, RAIL_LIMITS } from "@/lib/rail-width";

/** The rail's element, on the site and in the console. */
export const RAIL_ID = "site-rail";

/** The rail as it is drawn right now, and how far it may go (src/rail.css). */
function measure(): ResizeBounds {
	const max = paneMaxFor(window.innerWidth, RAIL_LIMITS);
	const { min } = RAIL_LIMITS;
	const rail = document.getElementById(RAIL_ID);
	if (!rail) {
		return { max, min, width: min };
	}
	const style = getComputedStyle(rail);
	const pad = Number.parseFloat(style.paddingLeft) || 0;
	const rem =
		Number.parseFloat(getComputedStyle(document.documentElement).fontSize) ||
		16;
	// Two looks have no icon column to close to (src/site-looks.css).
	const stays = style.getPropertyValue("--rail-stays").trim() === "1";
	return {
		closed: stays ? undefined : 4 * rem,
		max,
		min,
		width: Math.round(rail.getBoundingClientRect().width - pad),
	};
}

/**
 * Drags the sidebar's edge (#1820). A drag that ends wide keeps the sidebar
 * open at that width; one that ends very narrow closes it to its icons, and
 * its edge opens it again. `saved` is the kept width (null: the default).
 */
export function useRailResize(saved: number | null) {
	/** The width under the pointer, not saved yet. */
	const [draft, setDraft] = useState<number | null>(null);
	/**
	 * Just closed by its edge: it stays closed until the pointer or the focus
	 * leaves it, or the pointer still over it would open it at once.
	 */
	const [shut, setShut] = useState(false);

	useEffect(() => {
		if (!shut) {
			return;
		}
		const over = (event: PointerEvent) => {
			const { target } = event;
			if (!(target instanceof Element && target.closest(".rail-room"))) {
				setShut(false);
			}
		};
		const tap = (event: PointerEvent) => {
			if (event.pointerType !== "mouse") {
				setShut(false);
			}
		};
		const focus = () => setShut(false);
		document.addEventListener("pointerover", over);
		document.addEventListener("pointerdown", tap);
		document.addEventListener("focusin", focus);
		return () => {
			document.removeEventListener("pointerover", over);
			document.removeEventListener("pointerdown", tap);
			document.removeEventListener("focusin", focus);
		};
	}, [shut]);

	const { dragging, handlers } = useResizeHandle({
		measure,
		onCommit: (width) => {
			setDraft(null);
			if (isRailClosed(width)) {
				setRailKeptOpen(false);
				setShut(true);
				return;
			}
			setRailWidth(width);
			if (measure().closed !== undefined) {
				setRailKeptOpen(true);
			}
		},
		onReset: () => {
			setDraft(null);
			setRailWidth(null);
		},
		onResize: setDraft,
	});

	const closing = draft !== null && isRailClosed(draft);
	let drag: "closed" | "open" | undefined;
	if (draft !== null) {
		drag = closing ? "closed" : "open";
	}
	return {
		/** For the shell's `data-rail-drag` (src/rail.css). */
		drag,
		handle: { dragging, handlers },
		shut,
		width: draft === null || closing ? saved : draft,
	};
}
