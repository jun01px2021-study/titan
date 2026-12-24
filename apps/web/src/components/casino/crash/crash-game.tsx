"use client";

import type { CrashView } from "@hype/contracts/crash";
import {
	CRASH_TABLE_NAMES,
	CRASH_TABLES,
	isCrashTable,
} from "@hype/contracts/crash-rules";
import { Skeleton } from "@hype/ui/components/skeleton";

import { QueryError } from "@/components/site/query-state";
import { TablePicker, useTableParam } from "../tables/table-picker";
import { CrashTableView } from "./crash-table";
import { useCrashTable } from "./use-crash";

/** Crash (#155): a table by its stakes, one shared round at each. */
export function CrashGame({ initial }: { initial: CrashView | null }) {
	const [table, setTable] = useTableParam(isCrashTable, "scrap");
	const { clockOffset, query } = useCrashTable(table, initial);
	const view = query.data;
	return (
		<div className="space-y-4">
			<TablePicker
				isTable={isCrashTable}
				names={CRASH_TABLE_NAMES}
				onTable={setTable}
				players={view?.tables ?? []}
				table={table}
				tables={CRASH_TABLES}
			/>
			{view ? (
				<CrashTableView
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
			{view || query.error ? null : <Skeleton className="h-[30rem]" />}
		</div>
	);
}
