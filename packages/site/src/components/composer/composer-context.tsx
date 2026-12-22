"use client";

import {
	createContext,
	type Dispatch,
	type ReactNode,
	useContext,
} from "react";
import { createPortal } from "react-dom";

import type { ComposerAction, ComposerState } from "./composer-state";

/*
 * What the comment lists use of the floating composer. Kept apart from the
 * bar itself (composer-root.tsx), so the feed, which draws the same comment
 * lists without a bar, carries none of the bar's code.
 */

export interface ComposerContextValue {
	dispatch: Dispatch<ComposerAction>;
	/** The bar's reply panel, where the page's reply box is drawn. */
	replySlot: HTMLElement | null;
	/** The name on the folded pill; the reply box in the bar uses the same prompt. */
	replyTo: string | null;
	setReplySlot: (el: HTMLElement | null) => void;
	state: ComposerState;
}

export const ComposerContext = createContext<ComposerContextValue | null>(null);

/** The page's floating composer, or null where a page has none. */
export function useComposer(): ComposerContextValue | null {
	return useContext(ComposerContext);
}

/**
 * Draws its children (the reply box, or the sign-in when signed out) in the
 * floating reply bar. Nothing on a page without one.
 */
export function ComposerReply({ children }: { children: ReactNode }) {
	const composer = useComposer();
	if (!composer?.replySlot) {
		return null;
	}
	return createPortal(children, composer.replySlot);
}

/** Where the bar sits: sticky at the end of the page column. */
export const BAR_POSITION = [
	"sticky z-10 mt-6",
	// Phone: clear of the bottom bar and its raised Play button (the
	// launcher, without that bar, sets --composer-bottom).
	"bottom-[var(--composer-bottom,calc(6.5rem+env(safe-area-inset-bottom)))] md:bottom-4",
].join(" ");

/** The bar's surface: the popover pill on a thin line, no shadow (#1415). */
export const BAR_SURFACE =
	"rounded-3xl border border-border bg-popover p-1.5 text-popover-foreground";
