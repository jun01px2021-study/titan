"use client";

import { useEffect, useRef } from "react";

/** Asks for the next page when the end of a dialog's list scrolls into view. */
export function MoreWhenSeen({ onMore }: { onMore: () => void }) {
	const sentinel = useRef<HTMLDivElement>(null);
	const more = useRef(onMore);
	more.current = onMore;
	useEffect(() => {
		const node = sentinel.current;
		if (!node || typeof IntersectionObserver === "undefined") {
			return;
		}
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((entry) => entry.isIntersecting)) {
					more.current();
				}
			},
			{
				root: node.closest<HTMLElement>("[data-slot=dialog-content]"),
				rootMargin: "240px",
			}
		);
		observer.observe(node);
		return () => observer.disconnect();
	}, []);
	return <div aria-hidden="true" ref={sentinel} />;
}
