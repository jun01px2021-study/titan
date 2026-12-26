"use client";

import type {
	BountyClaimRow,
	BountyHunterRow,
	BountyTargetRow,
} from "@hype/contracts/stats";
import { HeadArt } from "@/components/bounty-heads/head-art";
import { Credits, Num } from "@/components/core/num";
import { PlayerPicture } from "@/components/player/player-picture";
import { RelativeTime } from "@/components/site/relative-time";
import { type Column, DataTable } from "./data-table";
import { mine, player, rank, useMySteamId } from "./leaderboard-tables";
import { PlayerCell } from "./player-cell";

const searchPlayer = (r: { player: { name: string } }) => r.player.name;

/**
 * The wanted player's head as they last looked on a server (#52); the avatar
 * of a player no server has seen, and where the head cannot be drawn. The name
 * stands next to it.
 */
function WantedHead({ row }: { row: BountyTargetRow }) {
	const avatar = <PlayerPicture className="size-7" player={row.player} />;
	return (
		<span
			aria-hidden
			className="flex size-9 shrink-0 items-center justify-center"
		>
			{row.look ? (
				<HeadArt
					fallback={
						<span className="absolute inset-0 grid place-items-center">
							{avatar}
						</span>
					}
					label={row.player.name}
					look={row.look}
				/>
			) : (
				avatar
			)}
		</span>
	);
}

/** Players with open bounties on them, biggest reward first (in-game `!bounty`). */
export function WantedTable({ rows }: { rows: BountyTargetRow[] }) {
	const me = useMySteamId();
	const columns: Column<BountyTargetRow>[] = [
		rank(),
		{
			...player<BountyTargetRow>(me, true, (r) => <WantedHead row={r} />),
			className: "max-w-40 sm:max-w-56",
		},
		{
			align: "right",
			cell: (r) => <Num value={r.bounties} />,
			className: "hidden sm:table-cell",
			header: "Bounties",
			id: "bounties",
			sort: (r) => r.bounties,
		},
		{
			align: "right",
			cell: (r) => <Credits cents={r.totalCents} className="text-success" />,
			header: "Reward",
			id: "reward",
			sort: (r) => r.totalCents,
		},
		{
			align: "right",
			cell: (r) =>
				r.lastPlacedAt ? (
					<RelativeTime
						className="text-muted-foreground"
						date={r.lastPlacedAt}
						withTitle
					/>
				) : null,
			className: "hidden sm:table-cell",
			header: "Last placed",
			id: "placed",
			sort: (r) => r.lastPlacedAt,
		},
	];
	return (
		<DataTable
			caption="Most wanted players"
			columns={columns}
			defaultSort={{ desc: true, id: "reward" }}
			empty="No open bounties right now. Type !bounty on a server to place one."
			name="wanted"
			pageSize={25}
			rowClassName={mine(me)}
			rowKey={(r) => r.player.steamId}
			rows={rows}
			search={searchPlayer}
		/>
	);
}

/** Players by the bounty credits they collected. */
export function HuntersTable({ rows }: { rows: BountyHunterRow[] }) {
	const me = useMySteamId();
	const columns: Column<BountyHunterRow>[] = [
		rank(),
		{ ...player<BountyHunterRow>(me), className: "max-w-40 sm:max-w-56" },
		{
			align: "right",
			cell: (r) => <Num value={r.kills} />,
			header: "Kills",
			id: "kills",
			sort: (r) => r.kills,
		},
		{
			align: "right",
			cell: (r) => <Num value={r.bounties} />,
			className: "hidden sm:table-cell",
			header: "Bounties",
			id: "bounties",
			sort: (r) => r.bounties,
		},
		{
			align: "right",
			cell: (r) => <Num value={r.heads} />,
			className: "hidden sm:table-cell",
			header: "Heads",
			id: "heads",
			sort: (r) => r.heads,
		},
		{
			align: "right",
			cell: (r) => (
				<Credits cents={r.collectedCents} className="text-success" />
			),
			header: "Collected",
			id: "collected",
			sort: (r) => r.collectedCents,
		},
	];
	return (
		<DataTable
			caption="Top bounty hunters"
			columns={columns}
			defaultSort={{ desc: true, id: "collected" }}
			empty="Nobody has collected a bounty yet."
			name="bounty-hunters"
			pageSize={25}
			rowClassName={mine(me)}
			rowKey={(r) => r.player.steamId}
			rows={rows}
			search={searchPlayer}
		/>
	);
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
			className: "max-w-36 sm:max-w-56",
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
			className: "max-w-40 sm:max-w-64",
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
