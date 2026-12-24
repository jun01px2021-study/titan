"use client";

import type { SaleRules } from "@hype/contracts/commerce";

import { TimeLeft } from "@/components/supply/time-left";

/** "Ends in 2 d 4 h", on the server's clock. Nothing without an end date. */
export function EndsIn({
	now,
	onEnd,
	rules,
}: {
	/** The server's time in the answer that carried `rules`. */
	now: string;
	onEnd: (endsAt: string) => void;
	rules?: SaleRules;
}) {
	const endsAt = rules?.endsAt;
	return endsAt ? (
		<>
			Ends in{" "}
			<TimeLeft
				className="font-semibold text-foreground"
				doneLabel="a moment"
				// A moved end is a new countdown (it fires once).
				key={endsAt}
				onDone={() => onEnd(endsAt)}
				serverNow={now}
				to={endsAt}
			/>
		</>
	) : null;
}
