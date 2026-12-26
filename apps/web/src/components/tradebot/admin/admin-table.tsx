"use client";

import {
	TableBody,
	TableHead,
	TableHeader,
	TableRow,
} from "@hype/ui/components/table";
import type { ReactNode } from "react";

import {
	StackCell,
	StackTable,
	type StackWidth,
} from "@/components/admin/kit/stack-table";

/** A column heading; `numeric` right-aligns it, "" is the actions column. */
export interface AdminColumn {
	label: string;
	numeric?: boolean;
}

/**
 * The table of the admin tabs: headings from `columns`, one row of StackCells
 * per item (or the `empty` line across every column), then `end` (the list end
 * of an endless list). Under the `stack` width a row is a block.
 */
export function AdminTable({
	columns,
	empty,
	rows,
	stack = "5xl",
	end,
}: {
	columns: AdminColumn[];
	empty: string;
	end?: ReactNode;
	rows: ReactNode[];
	stack?: StackWidth;
}) {
	return (
		<>
			<StackTable stack={stack}>
				<TableHeader>
					<TableRow>
						{columns.map((column) => (
							<TableHead
								className={column.numeric ? "text-right" : undefined}
								key={column.label || "actions"}
							>
								{column.label || null}
							</TableHead>
						))}
					</TableRow>
				</TableHeader>
				<TableBody>
					{rows.length ? (
						rows
					) : (
						<TableRow>
							<StackCell
								className="py-8 text-center text-muted-foreground"
								colSpan={columns.length}
								lead
							>
								{empty}
							</StackCell>
						</TableRow>
					)}
				</TableBody>
			</StackTable>
			{end}
		</>
	);
}
