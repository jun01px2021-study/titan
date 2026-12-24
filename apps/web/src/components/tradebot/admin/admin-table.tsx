"use client";

import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@hype/ui/components/table";
import type { ReactNode } from "react";

/** A column heading; `numeric` right-aligns it, "" is the actions column. */
export interface AdminColumn {
	label: string;
	numeric?: boolean;
}

/**
 * The table of the admin tabs: headings from `columns`, one row per item (or
 * the `empty` line across every column), then `end` (the list end of an
 * endless list).
 */
export function AdminTable({
	columns,
	empty,
	rows,
	end,
}: {
	columns: AdminColumn[];
	empty: string;
	end?: ReactNode;
	rows: ReactNode[];
}) {
	return (
		<>
			<Table>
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
							<TableCell
								className="py-8 text-center text-muted-foreground"
								colSpan={columns.length}
							>
								{empty}
							</TableCell>
						</TableRow>
					)}
				</TableBody>
			</Table>
			{end}
		</>
	);
}
