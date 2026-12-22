"use client";

import type {
	StaffContentKind,
	StaffContentRow,
} from "@hype/contracts/staff-content";
import {
	Table,
	TableBody,
	TableHead,
	TableHeader,
	TableRow,
} from "@hype/ui/components/table";

import { SelectPageCheckbox } from "@/components/admin/bulk/bulk-bar";
import type { BulkSelection } from "@/components/admin/bulk/use-bulk-selection";

import { PostRow, type RowAction } from "./post-row";

const COLUMN: Record<StaffContentKind, string> = {
	comment: "Comment",
	post: "Post",
	wall: "Profile comment",
};

/** The list of one kind, with a checkbox per row for the bulk actions. */
export function PostsTable({
	kind,
	items,
	selection,
	busy,
	onOpen,
	onAction,
}: {
	kind: StaffContentKind;
	items: StaffContentRow[];
	selection: BulkSelection;
	busy: boolean;
	onOpen: (row: StaffContentRow) => void;
	onAction: (row: StaffContentRow, action: RowAction) => void;
}) {
	const showCounts = kind !== "wall";
	return (
		<Table aria-label={`${COLUMN[kind]}s`}>
			<TableHeader>
				<TableRow>
					<TableHead className="w-8 pl-3">
						<SelectPageCheckbox disabled={busy} selection={selection} />
					</TableHead>
					<TableHead className="hidden md:table-cell">Author</TableHead>
					<TableHead>{COLUMN[kind]}</TableHead>
					{showCounts ? (
						<TableHead className="hidden text-right lg:table-cell">
							{kind === "post" ? "Likes and comments" : "Likes"}
						</TableHead>
					) : null}
					<TableHead className="hidden md:table-cell">Written</TableHead>
					<TableHead>
						<span className="sr-only md:not-sr-only">State</span>
					</TableHead>
					<TableHead className="w-10 pr-3">
						<span className="sr-only">Actions</span>
					</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{items.map((row) => (
					<PostRow
						busy={busy}
						key={row.id}
						onAction={(action) => onAction(row, action)}
						onOpen={() => onOpen(row)}
						row={row}
						selection={selection}
						showCounts={showCounts}
					/>
				))}
			</TableBody>
		</Table>
	);
}
