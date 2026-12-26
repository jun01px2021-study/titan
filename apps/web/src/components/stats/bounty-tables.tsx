"use client";

import type { BountyClaimRow, BountyTargetRow } from "@hype/contracts/stats";
import { HeadArt } from "@/components/bounty-heads/head-art";
import { Credits } from "@/components/core/num";
import { RelativeTime } from "@/components/site/relative-time";
import { WantedAvatar, WantedTable } from "./bounty-board-tables";
import { type Column, DataTable } from "./data-table";
import { PlayerCell } from "./player-cell";

/**
 * The wanted player's head as they last looked on a server (#52); the avatar
 * of a player no server has seen, and where the head cannot be drawn. The name
 * stands next to it.
 */
const headOf = (row: BountyTargetRow) =>
	row.look ? (
		<HeadArt
			fallback={
				<span className="absolute inset-0 grid place-items-center">
					<WantedAvatar row={row} />
				</span>
			}
			label={row.player.name}
			look={row.look}
		/>
	) : (
		<WantedAvatar row={row} />
	);

/** The most wanted players, each with their head. */
export function WantedHeadsTable({ rows }: { rows: BountyTargetRow[] }) {
	return <WantedTable head={headOf} rows={rows} />;
}

/**
 * The latest kills that collected a bounty. On a phone the time is under the
 * hunter and the reward under the target, so no column is off the side.
 */
export function RecentClaimsTable({ rows }: { rows: BountyClaimRow[] }) {
	const columns: Column<BountyClaimRow>[] = [
		{
			cell: (r) => (
				<>
					<PlayerCell player={r.hunter} />
					<RelativeTime
						className="block pl-8 text-muted-foreground text-xs sm:hidden"
						date={r.claimedAt}
						withTitle
					/>
				</>
			),
			className: "max-w-36 sm:max-w-44 lg:max-w-56",
			header: "Hunter",
			id: "hunter",
		},
		{
			cell: (r) => (
				<span className="flex min-w-0 items-center gap-2">
					{r.head ? (
						<HeadArt
							className="size-9 shrink-0 max-sm:hidden"
							label={`The head of ${r.target.name}`}
							look={r.head}
						/>
					) : null}
					<span className="min-w-0">
						<PlayerCell player={r.target} />
						<span className="block pl-8 text-xs sm:hidden">
							<Credits cents={r.cents} className="text-success" />
						</span>
					</span>
				</span>
			),
			className: "max-w-40 sm:max-w-52 lg:max-w-64",
			header: "Target",
			id: "target",
		},
		{
			align: "right",
			cell: (r) => <Credits cents={r.cents} className="text-success" />,
			className: "hidden sm:table-cell",
			header: "Reward",
			id: "reward",
			sort: (r) => r.cents,
		},
		{
			align: "right",
			cell: (r) => (
				<RelativeTime
					className="text-muted-foreground"
					date={r.claimedAt}
					withTitle
				/>
			),
			className: "hidden sm:table-cell",
			header: "When",
			id: "when",
			sort: (r) => r.claimedAt,
		},
	];
	return (
		<DataTable
			caption="Bounties collected lately"
			columns={columns}
			defaultSort={{ desc: true, id: "when" }}
			empty="No bounty has been collected yet."
			name="bounty-claims"
			pageSize={15}
			rowKey={(r) => `${r.hunter.steamId}-${r.target.steamId}-${r.claimedAt}`}
			rows={rows}
		/>
	);
}
