"use client";

// The staff board of /admin/board (#497): GitHub issues, reported forum
// threads, support and Discord as one kanban board. Four columns side by side
// on a wide screen, two on a tablet, one at a time on a phone.
import {
	BOARD_COLUMN_LABELS,
	BOARD_DONE_DAYS,
	BOARD_LIMIT_MAX,
	BOARD_PAGE,
	BOARD_SOURCE_LABELS,
	type BoardColumn,
	type BoardResponse,
	type BoardSource,
} from "@hype/contracts/staff-board";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { SquareKanbanIcon } from "lucide-react";
import { useId } from "react";

import { useSearchText } from "@/components/admin/content/use-search-text";
import {
	FilterBar,
	FilterChips,
	SearchField,
} from "@/components/admin/kit/controls";
import { EmptyState } from "@/components/admin/kit/surface";
import { Num } from "@/components/core/num";
import { QueryState, SkeletonList } from "@/components/site/query-state";
import { RelativeTime } from "@/components/site/relative-time";

import { BoardCardView } from "./board-card";
import { columnOptions, sourceOptions } from "./board-text";
import { useBoardFilters, useBoardQuery, useBoardShown } from "./use-board";

const GRID = "md:grid md:grid-cols-2 md:items-start md:gap-3 xl:grid-cols-4";

/** What the viewer should know about the cards: missing ones, and their age. */
function BoardNotes({
	board: { cut, github },
	source,
}: {
	board: BoardResponse;
	source: BoardSource | undefined;
}) {
	const missing = cut.filter((s) => !source || s === source);
	const hasGithub = !source || source === "github";
	return (
		<div className="grid gap-1 text-muted-foreground text-xs">
			{missing.length > 0 ? (
				<p>
					Only the newest open items are read from{" "}
					{missing.map((s) => BOARD_SOURCE_LABELS[s]).join(", ")}: there are too
					many for one board.
				</p>
			) : null}
			{hasGithub && !github.enabled ? (
				<p>GitHub issues are not updated: the server has no GitHub token.</p>
			) : null}
			{hasGithub && github.syncedAt ? (
				<p>
					<RelativeTime date={github.syncedAt} prefix="GitHub issues read" />
				</p>
			) : null}
			{hasGithub && github.enabled && !github.syncedAt ? (
				<p>GitHub issues are being read for the first time.</p>
			) : null}
		</div>
	);
}

function Column({
	busy,
	column: { cards, column, total },
	isChosen,
	onMore,
	shown,
}: {
	busy: boolean;
	column: BoardResponse["columns"][number];
	/** The one column a phone shows. */
	isChosen: boolean;
	onMore: () => void;
	shown: number;
}) {
	const headingId = useId();
	const visible = cards.slice(0, shown);
	const left = total - visible.length;
	return (
		<section
			aria-labelledby={headingId}
			className={cn(
				"min-w-0 rounded-xl bg-tint p-2",
				!isChosen && "max-md:hidden"
			)}
		>
			{/* On a phone the chosen chip above already says it. */}
			<h2
				className="flex items-center justify-between gap-2 px-1 pb-2 font-semibold text-sm max-md:sr-only"
				id={headingId}
			>
				{BOARD_COLUMN_LABELS[column]}
				<span className="font-normal text-muted-foreground tabular-nums">
					<Num value={total} />
				</span>
			</h2>
			{visible.length > 0 ? (
				<ul className="grid gap-2">
					{visible.map((card) => (
						<li className="min-w-0" key={card.key}>
							<BoardCardView card={card} />
						</li>
					))}
				</ul>
			) : (
				<p className="px-1 py-6 text-center text-muted-foreground text-sm">
					{column === "done"
						? `Nothing finished in the last ${BOARD_DONE_DAYS} days.`
						: "Nothing here."}
				</p>
			)}
			{left > 0 && shown < BOARD_LIMIT_MAX ? (
				<Button
					busy={busy}
					className="mt-2 w-full"
					onClick={onMore}
					variant="ghost"
				>
					Show more ({left} left)
				</Button>
			) : null}
			{left > 0 && shown >= BOARD_LIMIT_MAX ? (
				<p className="px-1 pt-3 pb-1 text-center text-muted-foreground text-xs">
					{left} more. Search to find them.
				</p>
			) : null}
		</section>
	);
}

/** Cards of the first column on a phone, two on a tablet, all four beyond. */
const SKELETONS = [
	{ className: "grid gap-2", count: 4, key: "first" },
	{ className: "grid gap-2 max-md:hidden", count: 3, key: "second" },
	{ className: "grid gap-2 max-xl:hidden", count: 3, key: "third" },
	{ className: "grid gap-2 max-xl:hidden", count: 2, key: "fourth" },
] as const;

const BoardSkeleton = () => (
	<div aria-hidden className={GRID}>
		{SKELETONS.map(({ className, count, key }) => (
			<div className={className} key={key}>
				<SkeletonList className="h-32 rounded-xl" count={count} />
			</div>
		))}
	</div>
);

export function Board() {
	const [filters, setFilters] = useBoardFilters();
	const [search, setSearch] = useSearchText(filters.q ?? "", (next) =>
		setFilters({ q: next })
	);
	const [shown, setShown] = useBoardShown();
	const query = useBoardQuery(filters, shown);
	const board = query.data;
	const isFiltered = Boolean(filters.q || filters.source);
	const showMore = (column: BoardColumn) =>
		setShown({
			...shown,
			[column]: Math.min(shown[column] + BOARD_PAGE, BOARD_LIMIT_MAX),
		});
	return (
		<div className="space-y-3">
			<FilterBar>
				<SearchField
					label="Search the board"
					onChange={setSearch}
					placeholder="Title, label, name or #number"
					value={search}
				/>
				<FilterChips
					label="Source"
					onChange={(source) => setFilters({ source })}
					options={sourceOptions(board?.open)}
					value={filters.source ?? ""}
				/>
			</FilterBar>
			<FilterChips
				className="md:hidden"
				label="Column"
				onChange={(column) => setFilters({ column })}
				options={columnOptions(board?.columns)}
				value={filters.column}
			/>
			<QueryState
				empty={
					<EmptyState
						hint={
							isFiltered
								? "Clear the search or choose another source."
								: "New issues, reports, tickets and Discord problems show up here."
						}
						icon={SquareKanbanIcon}
						title={isFiltered ? "No card matches" : "Nothing left to do"}
					/>
				}
				// A failed refresh keeps the cards that are there.
				error={board ? null : query.error}
				isEmpty={board?.columns.every((c) => c.total === 0) ?? false}
				loading={query.isPending}
				onRetry={query.refetch}
				skeleton={<BoardSkeleton />}
			>
				<div className={GRID}>
					{board?.columns.map((column) => (
						<Column
							busy={query.isPlaceholderData}
							column={column}
							isChosen={column.column === filters.column}
							key={column.column}
							onMore={() => showMore(column.column)}
							shown={shown[column.column]}
						/>
					))}
				</div>
			</QueryState>
			{board ? <BoardNotes board={board} source={filters.source} /> : null}
		</div>
	);
}
