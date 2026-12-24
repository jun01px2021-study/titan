import { buttonVariants } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import Link from "next/link";

/**
 * The button of a contract that only Titan+ members get (#370), for everyone
 * else. `compact` is the small one of a row in the list view.
 */
export function PlusLink({ compact = false }: { compact?: boolean }) {
	return (
		<Link
			className={cn(
				buttonVariants({ size: compact ? "sm" : "lg", variant: "outline" }),
				!compact && "w-full"
			)}
			href="/plus"
		>
			Get Titan+
		</Link>
	);
}
