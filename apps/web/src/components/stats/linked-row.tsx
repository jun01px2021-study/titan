"use client";

import { TableRow } from "@hype/ui/components/table";
import { cn } from "@hype/ui/lib/utils";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import type { MouseEvent, ReactNode } from "react";

/** What keeps its own click inside a row that opens a page. */
const OWN_CLICK = "a, button, details, input, label, select, textarea";

/**
 * A table row that opens a page from anywhere on it, by mouse and touch. It
 * needs a real link to the same page in one of its cells: that one is for the
 * keyboard and screen readers. Links, buttons and opened details in the row
 * keep their own click, and so does marking text.
 */
export function LinkedRow({
	children,
	className,
	href,
}: {
	children: ReactNode;
	className?: string;
	href: Route;
}) {
	const router = useRouter();
	const open = (event: MouseEvent<HTMLTableRowElement>) => {
		const target = event.target as Element;
		if (
			// React also hands on the clicks of a dialog opened from the row.
			!event.currentTarget.contains(target) ||
			target.closest(OWN_CLICK) ||
			window.getSelection()?.type === "Range"
		) {
			return;
		}
		if (event.ctrlKey || event.metaKey) {
			window.open(href, "_blank", "noopener");
			return;
		}
		router.push(href);
	};
	return (
		<TableRow className={cn("cursor-pointer", className)} onClick={open}>
			{children}
		</TableRow>
	);
}
