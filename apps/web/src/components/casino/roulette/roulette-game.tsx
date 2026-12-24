"use client";

import type { RouletteView } from "@hype/contracts/roulette";
import {
	isRouletteTable,
	ROULETTE_TABLE_NAMES,
	ROULETTE_TABLES,
	type RouletteTable,
} from "@hype/contracts/roulette-rules";
import { Skeleton } from "@hype/ui/components/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@hype/ui/components/toggle-group";
import { useSearchParams } from "next/navigation";

import { QueryError } from "@/components/site/query-state";
import { countLabel } from "../format";
import { RouletteTableView } from "./roulette-table";
import { useRouletteTable } from "./use-roulette";

/** The table is in the address (`?table=refined`), so a link opens it. */
function useTableParam(): [RouletteTable, (table: RouletteTable) => void] {
	const asked = useSearchParams().get("table");
	const table = isRouletteTable(asked) ? asked : "scrap";
	const setTable = (next: RouletteTable) => {
		const url = new URL(window.location.href);
		if (next === "scrap") {
			url.searchParams.delete("table");
		} else {
			url.searchParams.set("table", next);
		}
		window.history.replaceState(null, "", `${url.pathname}${url.search}`);
	};
	return [table, setTable];
}

/** Roulette (#848): a table by its stakes, one shared round at each. */
export function RouletteGame({ initial }: { initial: RouletteView | null }) {
	const [table, setTable] = useTableParam();
	const { clockOffset, query } = useRouletteTable(table, initial);
	const view = query.data;
	const players = new Map(
		(view?.tables ?? []).map((t) => [t.table, t.players])
	);
	return (
		<div className="space-y-4">
			<ToggleGroup
				aria-label="Table"
				className="flex-wrap"
				onValueChange={(value) => {
					const [next] = value as string[];
					if (isRouletteTable(next)) {
						setTable(next);
					}
				}}
				value={[table]}
				variant="outline"
			>
				{ROULETTE_TABLES.map((id) => {
					const count = players.get(id) ?? 0;
					return (
						<ToggleGroupItem
							className="h-9 aria-pressed:bg-brand aria-pressed:text-brand-foreground"
							key={id}
							value={id}
						>
							{ROULETTE_TABLE_NAMES[id]}
							{count > 0 ? (
								<span
									className="tabular-nums opacity-70"
									title={countLabel(count, "player", "players")}
								>
									{count}
									<span className="sr-only">
										{count === 1 ? " player" : " players"}
									</span>
								</span>
							) : null}
						</ToggleGroupItem>
					);
				})}
			</ToggleGroup>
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
