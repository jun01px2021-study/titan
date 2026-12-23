"use client";

import { useEffect } from "react";

/** The root layout's title template says the same (app/layout.tsx). */
const SUFFIX = " · titan.tf";

/**
 * Keeps the browser tab's title right when a page switches its own tabs in
 * place: the address changes with the History API, so the page's metadata is
 * not asked for again.
 */
export function usePageTitle(title: string): void {
	useEffect(() => {
		document.title = `${title}${SUFFIX}`;
	}, [title]);
}
