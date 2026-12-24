import { OUTPOST_MAX_OPEN_PLUS } from "@hype/contracts/outpost-limits";
import Link from "next/link";

/** "3 of 30 open listings used", with what Titan+ would give, in both post forms. */
export function ListingsUsed({
	max,
	open,
	plus,
}: {
	max: number;
	open: number;
	plus: boolean;
}) {
	return (
		<span className="text-muted-foreground text-xs tabular-nums">
			{open} of {max} open listings used
			{plus ? null : (
				<>
					{", "}
					{OUTPOST_MAX_OPEN_PLUS} with{" "}
					<Link className="underline underline-offset-2" href="/plus">
						Titan+
					</Link>
				</>
			)}
		</span>
	);
}
