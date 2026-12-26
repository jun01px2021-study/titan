"use client";

import {
	ADMIN_OVERVIEW_RANGE_DAYS,
	ADMIN_OVERVIEW_RANGES,
	type AdminOverviewRange,
} from "@hype/contracts/admin-overview";
import { OptionSelect } from "@hype/ui/components/option-select";
import { cn } from "@hype/ui/lib/utils";
import type { Route } from "next";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

const OPTIONS = ADMIN_OVERVIEW_RANGES.map((range) => ({
	label: `Last ${ADMIN_OVERVIEW_RANGE_DAYS[range]} days`,
	value: range,
}));

/**
 * The home's 7d / 30d / 90d switch, kept in the URL (`?range=`): a quiet
 * segmented control on a computer, a select that opens as a bottom drawer on
 * a phone.
 */
export function RangeSwitch({ range }: { range: AdminOverviewRange }) {
	const router = useRouter();
	const address = useSearchParams();
	// The other choices of the page stay in the address.
	const hrefOf = (next: AdminOverviewRange) => {
		const params = new URLSearchParams(address.toString());
		params.set("range", next);
		return `/admin?${params}` as Route;
	};
	return (
		<>
			<div className="md:hidden">
				<OptionSelect
					aria-label="Range"
					onValueChange={(next) => router.push(hrefOf(next), { scroll: false })}
					options={OPTIONS}
					value={range}
				/>
			</div>
			<nav
				aria-label="Range"
				className="hidden h-8 items-center gap-0.5 rounded-lg bg-card p-0.5 md:inline-flex"
			>
				{ADMIN_OVERVIEW_RANGES.map((r) => {
					const on = r === range;
					return (
						<Link
							aria-current={on ? "page" : undefined}
							className={cn(
								"flex h-7 items-center rounded-md px-2.5 font-medium text-sm tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
								on
									? "bg-tint-strong text-foreground"
									: "text-muted-foreground hover:text-foreground"
							)}
							href={hrefOf(r)}
							key={r}
							scroll={false}
							title={`Last ${ADMIN_OVERVIEW_RANGE_DAYS[r]} days`}
						>
							{r}
						</Link>
					);
				})}
			</nav>
		</>
	);
}
