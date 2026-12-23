import { buttonVariants } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import type { Route } from "next";
import Link from "next/link";

/** One small tab between two sibling lists of the workshop, a link to its page. */
export function PageTab({
	active,
	page,
}: {
	active: boolean;
	page: { path: string; tab: string };
}) {
	return (
		<Link
			aria-current={active ? "page" : undefined}
			className={cn(
				buttonVariants({ size: "sm", variant: active ? "secondary" : "ghost" })
			)}
			href={page.path as Route}
		>
			{page.tab}
		</Link>
	);
}
