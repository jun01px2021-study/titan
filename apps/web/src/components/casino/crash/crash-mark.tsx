import {
	CRASH_TABLE_NAMES,
	type CrashTable,
	crashText,
} from "@hype/contracts/crash-rules";
import { cn } from "@hype/ui/lib/utils";

/** From here on a crash point stands out in a list. */
const HIGH = 200;

/** Where a round crashed. */
export function CrashMark({ crash }: { crash: number }) {
	return (
		<span
			className={cn(
				"inline-flex h-7 min-w-14 shrink-0 items-center justify-center rounded-md bg-tint px-1.5 font-semibold text-sm tabular-nums",
				crash >= HIGH && "text-success"
			)}
			title={`Crashed at ${crashText(crash)}`}
		>
			{crashText(crash)}
		</span>
	);
}

/** "Scrap round 12". */
export const roundName = (table: CrashTable, number: number): string =>
	`${CRASH_TABLE_NAMES[table]} round ${number}`;
