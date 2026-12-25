"use client";

import { type RefObject, useEffect, useLayoutEffect, useState } from "react";

import { useLite } from "@/hooks/use-lite";
import { useOnScreen } from "@/hooks/use-on-screen";
import { prefersReducedMotion } from "@/lib/a11y";
import { whenUsable } from "@/lib/when-usable";
import type { FlairContext } from "./flair-model";

/** An avatar that only flies past while the page scrolls loads nothing. */
const STAY_MS = 150;

/** Quiet look: no flair in lists, so nothing moves there either. */
const isQuiet = () => document.documentElement.hasAttribute("data-quiet");

/**
 * Whether what moves on an avatar plays now (#1996): wherever the avatar is,
 * while the element that `ref` is on is on screen. False with reduced motion
 * and in low performance mode, where the still stays, and again as soon as it
 * scrolls away: whoever asks gives its pictures back then. Nothing starts
 * before the page can be used, and by then a weak device is in low
 * performance mode (lib/watch-speed.ts).
 */
export function useAvatarMotion<T extends Element>(
	context: FlairContext
): { plays: boolean; ref: RefObject<T | null> } {
	const mayMove = useLite() === false;
	const { onScreen, ref } = useOnScreen<T>(mayMove);
	const [plays, setPlays] = useState(false);
	useEffect(() => {
		if (
			!(mayMove && onScreen) ||
			prefersReducedMotion() ||
			(context === "list" && isQuiet())
		) {
			return;
		}
		let timer: number | undefined;
		const forget = whenUsable(() => {
			timer = window.setTimeout(() => setPlays(true), STAY_MS);
		});
		return () => {
			forget();
			window.clearTimeout(timer);
			setPlays(false);
		};
	}, [context, mayMove, onScreen]);
	return { plays, ref };
}

/**
 * Marks the box that the element of `ref` is in while its film shows, so the
 * stylesheet hides the still beside it (flair-avatar.css).
 */
export function useMovingMark(
	ref: RefObject<Element | null>,
	moving: boolean
): void {
	useLayoutEffect(() => {
		const box = ref.current?.parentElement;
		if (!(moving && box)) {
			return;
		}
		box.setAttribute("data-moving", "");
		return () => box.removeAttribute("data-moving");
	}, [moving, ref]);
}
