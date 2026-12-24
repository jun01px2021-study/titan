import {
	BALANCE_OPEN_MAX,
	BALANCE_OPEN_MAX_PLUS,
	type BalancePlaces,
	placesLeft,
} from "@hype/contracts/balance/suggestions";
import Link from "next/link";

import { countLabel } from "@/lib/format";

/** How many more suggestions somebody can open (#1825). */
export function PlacesLeft({ places }: { places: BalancePlaces }) {
	const left = placesLeft(places);
	if (left === null) {
		return (
			<p className="text-muted-foreground text-sm">
				You have {countLabel(places.open, "suggestion")} open to votes. Staff
				can open as many as they like.
			</p>
		);
	}
	return (
		<p
			className={
				left === 0
					? "rounded-lg bg-warning/15 px-3 py-2 text-sm"
					: "text-muted-foreground text-sm"
			}
		>
			{left === 0
				? `You have ${places.open} suggestions open to votes, and ${places.max} is the most you can have. Take one back or wait until a vote ends.`
				: `You can open ${left} more of ${places.max} suggestions.`}
			{places.max === BALANCE_OPEN_MAX ? (
				<>
					{" "}
					<Link className="underline underline-offset-2" href="/plus">
						Titan+
					</Link>{" "}
					players can have {BALANCE_OPEN_MAX_PLUS}.
				</>
			) : null}
		</p>
	);
}
