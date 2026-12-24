"use client";

import type { BlackjackView } from "@hype/contracts/blackjack";
import {
	BLACKJACK_TABLE_NAMES,
	BLACKJACK_TABLES,
	isBlackjackTable,
} from "@hype/contracts/blackjack-rules";
import { Skeleton } from "@hype/ui/components/skeleton";

import { QueryError } from "@/components/site/query-state";
import { TablePicker, useTableParam } from "../tables/table-picker";
import { BlackjackTableView } from "./blackjack-table";
import { useBlackjackTable } from "./use-blackjack";

/** Blackjack (#848): a table by its stakes, one shared round at each. */
export function BlackjackGame({ initial }: { initial: BlackjackView | null }) {
	const [table, setTable] = useTableParam(isBlackjackTable, "scrap");
	const { clockOffset, query } = useBlackjackTable(table, initial);
	const view = query.data;
	return (
		<div className="space-y-4">
			<TablePicker
				isTable={isBlackjackTable}
				names={BLACKJACK_TABLE_NAMES}
				onTable={setTable}
				players={view?.tables ?? []}
				table={table}
				tables={BLACKJACK_TABLES}
			/>
			{view ? (
				<BlackjackTableView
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
