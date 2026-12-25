"use client";

import { type RefObject, useEffect, useState } from "react";

import { useLite } from "@/hooks/use-lite";
import { useOnScreen } from "@/hooks/use-on-screen";
import { prefersReducedMotion } from "@/lib/a11y";
import type { FlairContext } from "./flair-model";

/** An avatar that only flies past while the page scrolls loads nothing. */
const STAY_MS = 150;

/** Quiet look: no flair in lists, so nothing moves there either. */
const isQuiet = () => document.documentElement.hasAttribute("data-quiet");

/**
 * Whether what moves on an avatar plays now (#1996): wherever the avatar is,
 * while the element that `ref` is on is on screen. False with reduced motion
 * and in low performance mode, where the still stays, and again as soon as it
 * scrolls away: whoever asks gives its pictures back then.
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
		const timer = window.setTimeout(() => setPlays(true), STAY_MS);
		return () => {
			window.clearTimeout(timer);
			setPlays(false);
		};
	}, [context, mayMove, onScreen]);
	return { plays, ref };
}
