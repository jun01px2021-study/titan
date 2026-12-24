"use client";

import type { RouletteView } from "@hype/contracts/roulette";
import {
	isRouletteTable,
	ROULETTE_TABLE_NAMES,
	ROULETTE_TABLES,
} from "@hype/contracts/roulette-rules";
import { Skeleton } from "@hype/ui/components/skeleton";

import { QueryError } from "@/components/site/query-state";
import { TablePicker, useTableParam } from "../tables/table-picker";
import { RouletteTableView } from "./roulette-table";
import { useRouletteTable } from "./use-roulette";

/** Roulette (#848): a table by its stakes, one shared round at each. */
export function RouletteGame({ initial }: { initial: RouletteView | null }) {
	const [table, setTable] = useTableParam(isRouletteTable, "scrap");
	const { clockOffset, query } = useRouletteTable(table, initial);
	const view = query.data;
	return (
		<div className="space-y-4">
			<TablePicker
				isTable={isRouletteTable}
				names={ROULETTE_TABLE_NAMES}
				onTable={setTable}
				players={view?.tables ?? []}
				table={table}
				tables={ROULETTE_TABLES}
			/>
			{view ? (
				<RouletteTableView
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
			{view || query.error ? null : <Skeleton className="h-[40rem]" />}
		</div>
	);
}
