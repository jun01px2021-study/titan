"use client";

// The list of /admin/ban-appeals (#1629): player, ban, date and status,
// newest first, endless. Filters stay in the address bar and are remembered in
// this browser; on a phone they open in a sheet from the bottom.
import type { AdminBanAppealRow } from "@hype/contracts/admin-ban-appeals";
import { BAN_APPEAL_STATUS_TEXT } from "@hype/contracts/ban-appeal";
import { GavelIcon } from "lucide-react";
import type { Route } from "next";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";

import { useSearchText } from "@/components/admin/content/use-search-text";
import { FilterChips, SearchField } from "@/components/admin/kit/controls";
import { Person } from "@/components/admin/kit/person";
import { StatusPill } from "@/components/admin/kit/status-pill";
import { EmptyState } from "@/components/admin/kit/surface";
import { useOpenedOnce } from "@/components/core/lazy-dialog";
import { FiltersButton } from "@/components/site/filters-button";
import { InfiniteEnd } from "@/components/site/infinite-list";
import { QueryState, SkeletonList } from "@/components/site/query-state";
import { formatDate } from "@/lib/format";

import { DATE_OPTIONS, STATUS_OPTIONS, STATUS_TONE } from "./ban-appeal-text";
import {
	activeFilters,
	type BanAppealFilters,
	type SetBanAppealFilters,
	useBanAppealFilters,
	useBanAppealList,
} from "./use-ban-appeals";

/* The phone's filter sheet is a chunk of its own, loaded on first open. */
const FilterSheet = dynamic(
	() => import("@/components/site/filter-sheet").then((m) => m.FilterSheet),
	{ ssr: false }
);

interface FilterProps {
	filters: BanAppealFilters;
	setFilters: SetBanAppealFilters;
}

/** Status and date: in place on a computer, in the sheet on a phone. */
function FilterControls({ filters, setFilters }: FilterProps) {
	return (
		<div className="flex min-w-0 flex-col gap-2">
			<FilterChips
				label="Status"
				onChange={(next) => setFilters({ status: next })}
				options={STATUS_OPTIONS}
				value={filters.status}
			/>
			<FilterChips
				label="Sent"
				onChange={(next) => setFilters({ date: next })}
				options={DATE_OPTIONS}
				value={filters.date}
			/>
		</div>
	);
}

function PhoneFilters({ filters, setFilters }: FilterProps) {
	const [open, setOpen] = useState(false);
	const mounted = useOpenedOnce(open);
	const active = activeFilters(filters);
	return (
		<>
			<FiltersButton
				active={active}
				className="sm:hidden"
				onClick={() => setOpen(true)}
			/>
			{mounted ? (
				<FilterSheet
					canClear={active > 0}
					onClear={() => setFilters({ date: "", status: "" })}
					onOpenChange={setOpen}
					open={open}
					showLabel="Show appeals"
				>
					<div className="pb-2">
						<FilterControls filters={filters} setFilters={setFilters} />
					</div>
				</FilterSheet>
			) : null}
		</>
	);
}

const COLUMNS =
	"sm:grid sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1.8fr)_minmax(0,0.8fr)_11rem] sm:items-center sm:gap-4";

/**
 * The player opens their profile card; the rest of the row opens the appeal
 * (no link inside a link).
 */
function Row({ row }: { row: AdminBanAppealRow }) {
	const { ban, player } = row;
	return (
		<div
			className={`flex flex-col gap-2 rounded-xl px-3 py-3 transition-colors hover:bg-tint ${COLUMNS}`}
		>
			<Person
				avatar={player.avatar}
				id={player.id}
				name={player.name}
				steamId={player.steamId}
				sub={`#${row.number}`}
			/>
			<Link
				aria-label={`Ban appeal #${row.number} of ${player.name}`}
				className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-md text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring sm:col-span-3 sm:grid sm:grid-cols-subgrid"
				href={`/admin/ban-appeals/${row.number}` as Route}
			>
				<span className="w-full min-w-0 sm:w-auto">
					<span className="block truncate font-medium">
						{ban ? ban.reason || "No reason given" : "Ban not recorded"}
					</span>
					{ban ? (
						<span className="block truncate text-muted-foreground text-xs">
							{ban.length}
							{ban.bannedBy ? ` · by ${ban.bannedBy.name}` : null}
						</span>
					) : null}
				</span>
				<span className="text-muted-foreground">
					{formatDate(row.createdAt)}
				</span>
				<span className="flex flex-wrap gap-1.5">
					<StatusPill tone={STATUS_TONE[row.status]}>
						{BAN_APPEAL_STATUS_TEXT[row.status]}
					</StatusPill>
					{row.waiting ? (
						<StatusPill dot tone="wait">
							Needs answer
						</StatusPill>
					) : null}
				</span>
			</Link>
		</div>
	);
}

/** Ban appeals, newest first. */
export function BanAppealList() {
	const [filters, setFilters] = useBanAppealFilters();
	const [q, setQ] = useSearchText(filters.q, (next) => setFilters({ q: next }));
	const { items, query } = useBanAppealList(filters);
	const filtered = Boolean(filters.q) || activeFilters(filters) > 0;
	return (
		<div className="min-w-0 space-y-3">
			<div className="flex items-center gap-2">
				<SearchField
					label="Search ban appeals"
					onChange={setQ}
					placeholder="Player, SteamID or appeal number"
					value={q}
				/>
				<PhoneFilters filters={filters} setFilters={setFilters} />
			</div>
			<div className="hidden sm:block">
				<FilterControls filters={filters} setFilters={setFilters} />
			</div>
			<QueryState
				empty={
					<EmptyState
						hint={
							filtered
								? "Clear a filter to see more."
								: "Appeals from the ban page and the ones staff add show up here."
						}
						icon={GavelIcon}
						title={filtered ? "No appeal matches" : "No ban appeals yet"}
					/>
				}
				error={query.error}
				isEmpty={items.length === 0}
				loading={query.isPending}
				onRetry={query.refetch}
				skeleton={<SkeletonList className="h-16" count={6} />}
			>
				<div
					aria-hidden
					className={`hidden px-3 text-muted-foreground text-xs ${COLUMNS}`}
				>
					<span>Player</span>
					<span>Ban</span>
					<span>Sent</span>
					<span>Status</span>
				</div>
				<ul className="grid gap-1">
					{items.map((row) => (
						<li key={row.id}>
							<Row row={row} />
						</li>
					))}
				</ul>
			</QueryState>
			<InfiniteEnd
				count={items.length}
				noun="appeals"
				query={query}
				skeletonClassName="h-16 rounded-xl"
			/>
		</div>
	);
}
