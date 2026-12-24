"use client";

import { ToggleGroup, ToggleGroupItem } from "@hype/ui/components/toggle-group";
import { useSearchParams } from "next/navigation";

import { countLabel } from "../format";

/** The table is in the address (`?table=refined`), so a link opens it. */
export function useTableParam<T extends string>(
	isTable: (value: unknown) => value is T,
	/** The table of the plain address. */
	first: T
): [T, (table: T) => void] {
	const asked = useSearchParams().get("table");
	const table = isTable(asked) ? asked : first;
	const setTable = (next: T) => {
		const url = new URL(window.location.href);
		if (next === first) {
			url.searchParams.delete("table");
		} else {
			url.searchParams.set("table", next);
		}
		window.history.replaceState(null, "", `${url.pathname}${url.search}`);
	};
	return [table, setTable];
}

/** The tables of a game by their stakes, with the players at each now. */
export function TablePicker<T extends string>({
	isTable,
	names,
	onTable,
	players,
	table,
	tables,
}: {
	isTable: (value: unknown) => value is T;
	names: Readonly<Record<T, string>>;
	onTable: (table: T) => void;
	players: readonly { players: number; table: T }[];
	table: T;
	tables: readonly T[];
}) {
	const counts = new Map(players.map((one) => [one.table, one.players]));
	return (
		<ToggleGroup
			aria-label="Table"
			className="flex-wrap"
			onValueChange={(value) => {
				const [next] = value as string[];
				if (isTable(next)) {
					onTable(next);
				}
			}}
			value={[table]}
			variant="outline"
		>
			{tables.map((id) => {
				const count = counts.get(id) ?? 0;
				return (
					<ToggleGroupItem
						className="h-9 aria-pressed:bg-brand aria-pressed:text-brand-foreground"
						key={id}
						value={id}
					>
						{names[id]}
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
	);
}
