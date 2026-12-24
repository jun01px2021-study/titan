"use client";

import type { ChemistryAdminRow } from "@hype/contracts/chemistry";
import { CHEMISTRY_RUN_SORTS } from "@hype/contracts/staff-list-options";
import { Button } from "@hype/ui/components/button";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@hype/ui/components/table";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { useSearchText } from "@/components/admin/content/use-search-text";
import {
	FilterBar,
	FilterChips,
	SearchField,
	SortSelect,
} from "@/components/admin/kit/controls";
import { useUrlFilters } from "@/components/admin/kit/use-url-filters";
import { ColouredText } from "@/components/name-tags/coloured-text";
import { QueryError } from "@/components/site/query-state";
import { api } from "@/lib/api-client";
import { qualityTextColor } from "@/lib/name-color";

const STATUSES = [
	{ label: "All", value: "all" },
	{ label: "Active", value: "active" },
	{ label: "Completed", value: "completed" },
	{ label: "Abandoned", value: "abandoned" },
];
const PAGE_RE = /^[1-9]\d{0,3}$/;
// Kept in the address; a module constant, as useUrlFilters wants it stable.
const DEFAULTS = { page: "1", q: "", sort: "newest", status: "all" };

interface Page {
	items: ChemistryAdminRow[];
	page: number;
	pages: number;
	total: number;
}

const day = (iso: string | null) => (iso ? iso.slice(0, 10) : "");

/** Staff, read only: every Chemistry Set run, with search, status and sort. */
export function AdminRuns() {
	const [filters, setFilters] = useUrlFilters(DEFAULTS);
	const [text, setText] = useSearchText(filters.q, (next) =>
		setFilters({ q: next })
	);
	const pick = (options: readonly { value: string }[], value: string) =>
		options.find((o) => o.value === value)?.value ?? options[0]?.value ?? "";
	const status = pick(STATUSES, filters.status);
	const sort = pick(CHEMISTRY_RUN_SORTS, filters.sort);
	const page = PAGE_RE.test(filters.page) ? Number(filters.page) : 1;
	const setPage = (next: number) => setFilters({ page: String(next) });
	const { q } = filters;
	const query = useQuery({
		placeholderData: keepPreviousData,
		queryFn: () =>
			api.get<Page>("/api/chemistry/admin/sets", { page, q, sort, status }),
		queryKey: ["chemistry", "admin", status, sort, q, page],
	});
	const narrowed = q !== "" || status !== "all";
	return (
		<div className="space-y-3">
			<FilterBar>
				<SearchField
					label="Search sets"
					onChange={setText}
					placeholder="Player name, SteamID or rarity"
					value={text}
				/>
				<FilterChips
					label="Status"
					onChange={(next) => setFilters({ status: next })}
					options={STATUSES}
					value={status}
				/>
				<SortSelect<string>
					onChange={(next) => setFilters({ sort: next })}
					options={CHEMISTRY_RUN_SORTS}
					value={sort}
				/>
			</FilterBar>
			{query.error ? (
				<QueryError error={query.error} onRetry={() => query.refetch()} />
			) : (
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Player</TableHead>
							<TableHead>Set</TableHead>
							<TableHead>Progress</TableHead>
							<TableHead>Status</TableHead>
							<TableHead>Started</TableHead>
							<TableHead>Ended</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{query.data?.items.map((row) => (
							<TableRow key={row.id}>
								<TableCell>
									{row.player.name}
									<span className="block text-muted-foreground text-xs">
										{row.player.steamId}
									</span>
								</TableCell>
								<TableCell>
									<span style={{ color: qualityTextColor(row.rarity) }}>
										{row.rarity}
									</span>{" "}
									<ColouredText text={row.target.name} />
								</TableCell>
								<TableCell className="tabular-nums">
									{row.added} of {row.needed}
								</TableCell>
								<TableCell>{row.status}</TableCell>
								<TableCell>{day(row.startedAt)}</TableCell>
								<TableCell>{day(row.endedAt)}</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			)}
			{query.data && query.data.total === 0 ? (
				<p className="text-muted-foreground text-sm">
					{narrowed ? "No set matches these filters." : "No sets yet."}
				</p>
			) : null}
			{query.data && query.data.pages > 1 ? (
				<div className="flex items-center gap-2">
					<Button
						disabled={page <= 1}
						onClick={() => setPage(page - 1)}
						size="sm"
						variant="outline"
					>
						Previous
					</Button>
					<span className="text-sm tabular-nums">
						Page {query.data.page} of {query.data.pages}
					</span>
					<Button
						disabled={page >= query.data.pages}
						onClick={() => setPage(page + 1)}
						size="sm"
						variant="outline"
					>
						Next
					</Button>
				</div>
			) : null}
		</div>
	);
}
