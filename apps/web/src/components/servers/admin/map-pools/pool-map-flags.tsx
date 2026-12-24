import {
	type FlaggedMap,
	POOL_MAP_FLAG_LABELS,
	POOL_MAP_FLAG_TEXTS,
	type PoolMapFlag,
} from "@hype/contracts/staff-map-pools";
import Link from "next/link";

import { StatusPill } from "@/components/admin/kit/status-pill";

import { MISSION_POOLS_HREF } from "../mission-pools/mission-queries";

/** Above a list with MvM maps: where the missions servers play are picked. */
export function MissionsNote() {
	return (
		<p className="rounded-lg bg-warning/10 px-3 py-2 text-sm">
			Mission switches are saved here, but the game does not use them. Pick the
			missions servers play in{" "}
			<Link className="underline underline-offset-4" href={MISSION_POOLS_HREF}>
				Mission pools
			</Link>
		</p>
	);
}

/** What a map lacks, next to its name. */
export function MapFlagPills({ flags }: { flags: readonly PoolMapFlag[] }) {
	return flags.map((flag) => (
		<StatusPill key={flag} tone="wait">
			{POOL_MAP_FLAG_LABELS[flag]}
		</StatusPill>
	));
}

/** The maps that lack something, for a confirmation. Scrolls when it is long. */
export function FlaggedMapList({
	flagged,
}: {
	flagged: readonly FlaggedMap[];
}) {
	return (
		<ul className="max-h-[min(18rem,26dvh)] space-y-2 overflow-y-auto overscroll-contain rounded-lg bg-warning/10 px-3 py-2 text-left text-sm">
			{flagged.map(({ flags, map }) => (
				<li key={map}>
					<span className="block break-all font-medium">{map}</span>
					{flags.map((flag) => (
						<span className="block text-muted-foreground" key={flag}>
							{POOL_MAP_FLAG_LABELS[flag]}: {POOL_MAP_FLAG_TEXTS[flag]}
						</span>
					))}
				</li>
			))}
		</ul>
	);
}
