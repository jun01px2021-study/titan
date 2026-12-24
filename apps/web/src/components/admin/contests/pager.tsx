"use client";

import { Button } from "@hype/ui/components/button";

/** "Page 1 of 3" with Previous and Next, for a list that has more pages. */
export function Pager({
	onPage,
	page,
	pages,
}: {
	onPage: (page: number) => void;
	page: number;
	pages: number;
}) {
	// A page that lost its last row keeps its way back.
	const last = Math.max(page, pages);
	if (last <= 1) {
		return null;
	}
	return (
		<nav
			aria-label="Pages"
			className="flex items-center justify-end gap-2 text-sm"
		>
			<span className="text-muted-foreground tabular-nums">
				Page {page} of {last}
			</span>
			<Button
				className="h-10 px-4"
				disabled={page <= 1}
				onClick={() => onPage(page - 1)}
				variant="secondary"
			>
				Previous
			</Button>
			<Button
				className="h-10 px-4"
				disabled={page >= last}
				onClick={() => onPage(page + 1)}
				variant="secondary"
			>
				Next
			</Button>
		</nav>
	);
}
