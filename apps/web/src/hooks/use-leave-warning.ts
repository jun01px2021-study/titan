"use client";

import { useEffect } from "react";

/**
 * While `active`, closing or reloading the tab asks the browser's own
 * question first: work that only lives in this page would be lost.
 */
export function useLeaveWarning(active: boolean) {
	useEffect(() => {
		if (!active) {
			return;
		}
		const ask = (event: BeforeUnloadEvent) => event.preventDefault();
		window.addEventListener("beforeunload", ask);
		return () => window.removeEventListener("beforeunload", ask);
	}, [active]);
}
