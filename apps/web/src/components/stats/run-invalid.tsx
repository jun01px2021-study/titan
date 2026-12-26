import type { MissionInvalid } from "@hype/contracts/mission-times";
import { Badge } from "@hype/ui/components/badge";
import { cn } from "@hype/ui/lib/utils";

import { invalidText } from "./mission-times";

/** The mark of a run that does not count (#1831), with the reason beside it. */
export function RunInvalid({
	className,
	invalid,
}: {
	className?: string;
	invalid?: MissionInvalid;
}) {
	return (
		<span
			className={cn(
				"flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground text-xs",
				className
			)}
		>
			<Badge variant="destructive">Invalid</Badge>
			{invalid ? <span>{invalidText(invalid)}</span> : null}
		</span>
	);
}
