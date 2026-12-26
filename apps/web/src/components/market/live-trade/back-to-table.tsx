import type { LiveTradeStatus } from "@hype/contracts/live-trades";
import { buttonVariants } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import Link from "next/link";
import { liveTradePath } from "./paths";

/** The viewer has a table open and is on another page: the way back. */
export function BackToTable({
	className,
	current,
}: {
	className?: string;
	current: NonNullable<LiveTradeStatus["current"]>;
}) {
	return (
		<section
			aria-label="Your open live trade"
			className={cn(
				"flex items-center justify-between gap-3 rounded-2xl bg-card p-4",
				className
			)}
		>
			<div className="min-w-0">
				<p className="truncate font-semibold">
					Live trade with {current.partner.name}
				</p>
				<p className="text-muted-foreground text-sm">
					The table closes if you stay away.
				</p>
			</div>
			<Link
				className={cn(buttonVariants(), "shrink-0")}
				href={liveTradePath(current.id)}
			>
				Back to the table
			</Link>
		</section>
	);
}
