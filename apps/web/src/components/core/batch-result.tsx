import { cn } from "@hype/ui/lib/utils";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/**
 * The summary card of a batch action (Break the Safe tries #1199, lottery auto
 * buy #1226), shown in the result window (#1721): an icon and headline, one
 * line of counts (`stats`, joined with dots), why it stopped early (`note`) and
 * the units (`children`, a list that scrolls inside the card).
 */
export function BatchSummary({
	children,
	headline,
	icon: Icon,
	note,
	stats,
	success = false,
}: {
	children?: ReactNode;
	headline: ReactNode;
	icon: LucideIcon;
	note?: ReactNode;
	stats: readonly ReactNode[];
	/** The batch won or made something: green. */
	success?: boolean;
}) {
	return (
		<div
			aria-live="polite"
			className={cn(
				"space-y-2 rounded-lg p-3",
				success ? "bg-success/10" : "bg-muted/40"
			)}
			role="status"
		>
			<p className="flex items-start gap-2 font-medium text-sm">
				<Icon
					className={cn(
						"mt-0.5 size-4 shrink-0",
						success ? "text-success" : "text-muted-foreground"
					)}
				/>
				<span>{headline}</span>
			</p>
			<p className="text-muted-foreground text-xs tabular-nums">
				{stats.reduce<ReactNode>(
					(line, stat) =>
						line === null ? (
							stat
						) : (
							<>
								{line} · {stat}
							</>
						),
					null
				)}
			</p>
			{note ? <p className="text-sm">{note}</p> : null}
			{children}
		</div>
	);
}
