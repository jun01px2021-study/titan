"use client";

import { adminXpForLevel } from "@hype/contracts/admin-xp";
import { Skeleton } from "@hype/ui/components/skeleton";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@hype/ui/components/table";
import { ChevronRightIcon, TrophyIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { Person } from "@/components/admin/kit/person";
import { EmptyState, Panel, StatTile } from "@/components/admin/kit/surface";
import { LoadError, RowsSkeleton } from "@/components/admin/people/list-states";
import { AdminRankBadge } from "@/components/admin-xp/rank-badge";
import { Num } from "@/components/core/num";
import { LevelBar } from "./level-bar";
import {
	identityOf,
	type StaffIdentity,
	useAdminXpLeaderboard,
	useStaffDirectory,
} from "./queries";

/** Where the staff directory (names and faces) is. */
type DirectoryState = "failed" | "loaded" | "loading";

/** "Former staff member" once the directory has loaded without them. */
function nameOf(identity: StaffIdentity | null, directory: DirectoryState) {
	if (identity) {
		return identity.name;
	}
	if (directory === "failed") {
		return "Name did not load";
	}
	return directory === "loaded" ? "Former staff member" : null;
}

/** Face and name, linking to the staff member's XP page. */
function StaffCell({
	href,
	identity,
	directory,
	you,
}: {
	href: Route;
	identity: StaffIdentity | null;
	/** Once the directory has loaded, a missing identity is former staff. */
	directory: DirectoryState;
	you: boolean;
}) {
	const name = nameOf(identity, directory);
	let sub: string | null = null;
	if (you) {
		sub = "You";
	} else if (identity) {
		sub = identity.steamId;
	} else if (directory === "loaded") {
		sub = "No longer on the team";
	}
	// The staff kit's Person draws the face (no id: the whole cell links to the
	// XP view instead of the staff user page).
	return (
		<Link className="group/person block min-w-0 max-w-64" href={href}>
			{name ? (
				<Person avatar={identity?.avatar} name={name} sub={sub} />
			) : (
				<span aria-busy="true" className="flex items-center gap-2.5">
					<span className="sr-only">Loading</span>
					<Skeleton className="size-9 shrink-0 rounded-full" />
					<span className="min-w-0 space-y-1.5">
						<Skeleton className="h-3.5 w-32" />
						<Skeleton className="h-3 w-24" />
					</span>
				</span>
			)}
		</Link>
	);
}

/** Every staff member with admin XP, highest total first. */
export function AdminXpLeaderboard({
	hrefOf,
	viewerId,
}: {
	hrefOf: (userId: string) => Route;
	viewerId: string;
}) {
	const board = useAdminXpLeaderboard();
	const directory = useStaffDirectory();
	if (board.isPending) {
		return <RowsSkeleton rows={8} />;
	}
	if (board.isError) {
		return (
			<LoadError
				error={board.error}
				onRetry={() => board.refetch()}
				title="Could not load the admin XP leaderboard"
			/>
		);
	}
	const rows = [...board.data].sort((a, b) => b.xp - a.xp);
	if (rows.length === 0) {
		return (
			<EmptyState
				hint="No staff member has earned admin XP yet. The first closed report, decided appeal or ban starts the board."
				icon={TrophyIcon}
				title="Nobody on the board yet"
			/>
		);
	}
	const today = rows.reduce((sum, r) => sum + r.today.xp, 0);
	let names: DirectoryState = "loading";
	if (directory.isSuccess) {
		names = "loaded";
	} else if (directory.isError) {
		names = "failed";
	}
	return (
		<>
			<div className="grid grid-cols-2 gap-3 md:max-w-xl">
				<StatTile
					hint="Staff with any admin XP"
					label="On the board"
					value={<Num value={rows.length} />}
				/>
				<StatTile
					hint="All staff together since 00:00 UTC"
					label="XP today"
					value={<Num value={today} />}
				/>
			</div>
			<Panel flush>
				<Table aria-label="Admin XP leaderboard">
					<TableHeader>
						<TableRow>
							<TableHead className="w-12 pl-3 text-right">#</TableHead>
							<TableHead>Staff member</TableHead>
							<TableHead className="hidden sm:table-cell">Rank</TableHead>
							<TableHead className="hidden w-56 lg:table-cell">
								Next level
							</TableHead>
							<TableHead className="text-right">XP</TableHead>
							<TableHead className="hidden text-right md:table-cell">
								Today
							</TableHead>
							<TableHead className="w-10 pr-3">
								<span className="sr-only">Open</span>
							</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{rows.map((r, i) => {
							const href = hrefOf(r.userId);
							const identity = identityOf(r, directory.data, r.userId);
							const badge = {
								level: r.level,
								rank: r.rank,
								rankName: r.rankName,
							};
							return (
								<TableRow key={r.userId}>
									<TableCell className="pl-3 text-right text-muted-foreground tabular-nums">
										{i + 1}
									</TableCell>
									<TableCell>
										<StaffCell
											directory={names}
											href={href}
											identity={identity}
											you={r.userId === viewerId}
										/>
										<AdminRankBadge
											badge={badge}
											className="mt-1.5 sm:hidden"
										/>
									</TableCell>
									<TableCell className="hidden sm:table-cell">
										<AdminRankBadge badge={badge} />
									</TableCell>
									<TableCell className="hidden lg:table-cell">
										<LevelBar
											from={adminXpForLevel(r.level)}
											to={r.nextLevelXp}
											xp={r.xp}
										/>
									</TableCell>
									<TableCell className="text-right font-medium tabular-nums">
										<Num value={r.xp} />
									</TableCell>
									<TableCell className="hidden text-right text-muted-foreground tabular-nums md:table-cell">
										<Num value={r.today.xp} /> / <Num value={r.today.cap} />
									</TableCell>
									<TableCell className="pr-3 text-right">
										<Link
											aria-label={`Admin XP of ${nameOf(identity, names) ?? "this staff member"}`}
											className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-tint hover:text-foreground"
											href={href}
										>
											<ChevronRightIcon className="size-4" />
										</Link>
									</TableCell>
								</TableRow>
							);
						})}
					</TableBody>
				</Table>
			</Panel>
		</>
	);
}
