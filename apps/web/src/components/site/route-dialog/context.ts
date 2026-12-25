"use client";

import {
	createContext,
	type ReactNode,
	type RefObject,
	useContext,
	useEffect,
} from "react";

import { useLeaveWarning } from "@/hooks/use-leave-warning";

/** What closing the dialog would cost: nothing, a save, or a draft. */
export interface DialogGuard {
	busy: boolean;
	dirty: boolean;
}

export const NOTHING_LOST: DialogGuard = { busy: false, dirty: false };

interface OpenDialog {
	/** Closes without a question; `refresh` loads the page behind it again. */
	close: (options?: { refresh?: boolean }) => void;
	guard: RefObject<DialogGuard>;
	/** The page's shape, while it loads. */
	skeleton: ReactNode;
}

export const RouteDialogContext = createContext<OpenDialog | null>(null);

/** What closes the route dialog this is in; null on a full page. */
export const useCloseDialog = (): OpenDialog["close"] | null =>
	useContext(RouteDialogContext)?.close ?? null;

/**
 * For a form that is a page and opens in the route dialog too: the dialog asks
 * before it drops a draft, and waits for a save. On a full page the browser
 * asks.
 */
export function useDialogGuard({ busy, dirty }: DialogGuard): void {
	const guard = useContext(RouteDialogContext)?.guard;
	useLeaveWarning(dirty);
	useEffect(() => {
		if (!guard) {
			return;
		}
		guard.current = { busy, dirty };
		return () => {
			guard.current = NOTHING_LOST;
		};
	}, [busy, dirty, guard]);
}
