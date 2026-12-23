// The ways to get an item in groups (#1622): what works now, how it was given
// out once, then the Marketplace and the Workshop.
import {
	CATALOG_STATUS_LABEL,
	type CatalogItemStatus,
	type CatalogWayState,
} from "@hype/contracts/item-catalog";
import type { CatalogWay } from "@hype/contracts/item-catalog-schemas";
import { cn } from "@hype/ui/lib/utils";

import {
	groupWays,
	NO_WAY_TEXT,
	SOURCE_ICON,
	WayName,
	WayPrice,
	wayKey,
	wayNote,
} from "./way-text";

const LINK =
	"rounded-sm underline decoration-muted-foreground/50 underline-offset-2 transition-colors hover:decoration-current focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function WayRow({ className, way }: { className?: string; way: CatalogWay }) {
	const Icon = SOURCE_ICON[way.source];
	const note = wayNote(way);
	return (
		<li
			className={cn(
				"flex items-start justify-between gap-3 py-2 text-sm",
				className
			)}
		>
			<span className="flex min-w-0 items-start gap-2">
				<Icon
					aria-hidden
					className="mt-0.5 size-4 shrink-0 text-muted-foreground"
				/>
				<span className="min-w-0 break-words">
					<span className="font-medium">
						<WayName className={LINK} way={way} />
					</span>
					{note ? (
						<span className="block text-muted-foreground text-xs tabular-nums">
							{note}
						</span>
					) : null}
				</span>
			</span>
			<WayPrice way={way} />
		</li>
	);
}

/** What stands over a group; the ways that work now need no heading. */
function headingOf(
	state: CatalogWayState,
	status: CatalogItemStatus
): string | null {
	if (state === "now") {
		return null;
	}
	if (state === "info") {
		return "Also";
	}
	return status === "gone" ? CATALOG_STATUS_LABEL.gone : "Before";
}

/**
 * Every way, grouped. `phoneMax`: ways after this many are left out below
 * the tablet size (the drawer has them all).
 */
export function WayGroups({
	phoneMax = Number.POSITIVE_INFINITY,
	status,
	ways,
}: {
	phoneMax?: number;
	status: CatalogItemStatus;
	ways: readonly CatalogWay[];
}) {
	return (
		<div className="space-y-3">
			{status === "unknown" ? (
				<p className="text-muted-foreground text-sm">{NO_WAY_TEXT}</p>
			) : null}
			{groupWays(ways).map(({ start, state, ways: list }) => {
				const heading = headingOf(state, status);
				return (
					<div className={cn(start >= phoneMax && "max-md:hidden")} key={state}>
						{heading ? (
							<h3 className="font-medium text-muted-foreground text-xs">
								{heading}
							</h3>
						) : null}
						<ul className="divide-y divide-border">
							{list.map((way, index) => (
								<WayRow
									className={cn(start + index >= phoneMax && "max-md:hidden")}
									key={wayKey(way)}
									way={way}
								/>
							))}
						</ul>
					</div>
				);
			})}
		</div>
	);
}
