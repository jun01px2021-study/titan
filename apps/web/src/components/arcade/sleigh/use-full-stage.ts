"use client";

import { type RefObject, useEffect } from "react";

/**
 * A run on a phone or a tablet fills the screen. The stage goes into the
 * browser's top layer (the popover API), so no box around it can cut it off,
 * and the page behind it does not scroll. A mouse keeps the page. On both the
 * site's own falling snow rests: the run has its own, and the frames.
 */
export function useFullStage(
	stage: RefObject<HTMLElement | null>,
	on: boolean
) {
	useEffect(() => {
		if (!on) {
			return;
		}
		const root = document.documentElement;
		root.setAttribute("data-game-on", "");
		return () => root.removeAttribute("data-game-on");
	}, [on]);

	useEffect(() => {
		const node = stage.current;
		if (!(on && node && matchMedia("(pointer: coarse)").matches)) {
			return;
		}
		const root = document.documentElement;
		const { overflow } = root.style;
		node.setAttribute("popover", "manual");
		try {
			node.showPopover?.();
		} catch {
			// An old browser: the stage is fixed to the window all the same.
		}
		root.style.overflow = "hidden";
		return () => {
			root.style.overflow = overflow;
			node.removeAttribute("popover");
		};
	}, [on, stage]);
}
