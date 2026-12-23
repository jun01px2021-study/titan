"use client";

import { lazy, type RefObject, Suspense } from "react";

/** Few texts have one: its code comes with the first that does. */
const PageMentionsView = lazy(() => import("./page-mentions-view"));

/**
 * The pills and cards of the pages a text mentions (#1757). Render it next to
 * the server HTML that `root` holds.
 */
export function PageMentions(props: {
	html: string;
	root: RefObject<HTMLElement | null>;
}) {
	return props.html.includes("page-mention") ? (
		<Suspense fallback={null}>
			<PageMentionsView {...props} />
		</Suspense>
	) : null;
}
