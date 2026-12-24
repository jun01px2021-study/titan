"use client";

import type { PokerView } from "@hype/contracts/poker";
import {
	isPokerTable,
	POKER_TABLE_NAMES,
	POKER_TABLES,
} from "@hype/contracts/poker-rules";
import { Skeleton } from "@hype/ui/components/skeleton";

import { QueryError } from "@/components/site/query-state";
import { TablePicker, useTableParam } from "../tables/table-picker";
import { PokerTableView } from "./poker-table";
import { usePokerTable } from "./use-poker";

/** Poker (#848): a table by its stakes, six chairs at each. */
export function PokerGame({ initial }: { initial: PokerView | null }) {
	const [table, setTable] = useTableParam(isPokerTable, "scrap");
	const { clockOffset, query } = usePokerTable(table, initial);
	const view = query.data;
	return (
		<div className="space-y-4">
			<TablePicker
				isTable={isPokerTable}
				names={POKER_TABLE_NAMES}
				onTable={setTable}
				players={view?.tables ?? []}
				table={table}
				tables={POKER_TABLES}
			/>
			{view ? (
				<PokerTableView
					clockOffset={clockOffset}
					key={view.table}
					view={view}
				/>
			) : null}
			{!view && query.error ? (
				<QueryError
					error={query.error}
					onRetry={() => query.refetch()}
					title="Couldn't load the table"
				/>
			) : null}
			{view || query.error ? null : <Skeleton className="h-[36rem]" />}
		</div>
	);
}
