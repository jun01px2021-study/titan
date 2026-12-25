import { buttonVariants } from "@hype/ui/components/button";
import type { Route } from "next";
import Link from "next/link";

/** "Page x of y · Previous · Next" for numbered (`PageResult`) server pages. */
export function PageLinks({
	page,
	pages,
	pathname,
	query = {},
	scroll,
}: {
	page: number;
	pages: number;
	pathname: Route;
	/** Extra query params kept on every link (filters, search). */
	query?: Record<string, string | undefined>;
	/** False for a list with more above it: the page stays where it is. */
	scroll?: boolean;
}) {
	if (pages <= 1) {
		return null;
	}
	const link = (target: number, label: string) => (
		<Link
			className={buttonVariants({ size: "sm", variant: "outline" })}
			href={{ pathname, query: { ...query, page: target } }}
			scroll={scroll}
		>
			{label}
		</Link>
	);
	return (
		<div className="flex items-center justify-end gap-2 text-sm">
			<span className="text-muted-foreground">
				Page {page} of {pages}
			</span>
			{page > 1 ? link(page - 1, "Previous") : null}
			{page < pages ? link(page + 1, "Next") : null}
		</div>
	);
}

/** `?page=` search param → page number ≥ 1. */
export const pageParam = (raw: string | undefined) =>
	Math.max(1, Number.parseInt(raw ?? "1", 10) || 1);
