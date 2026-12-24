import {
	type FlaggedMap,
	POOL_MAP_FLAG_LABELS,
	POOL_MAP_FLAG_TEXTS,
	type PoolMapFlag,
} from "@hype/contracts/staff-map-pools";

import { StatusPill } from "@/components/admin/kit/status-pill";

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
