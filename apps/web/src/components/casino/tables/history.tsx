"use client";

import { ToggleGroup, ToggleGroupItem } from "@hype/ui/components/toggle-group";
import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

import { useMe } from "@/hooks/use-me";

/** One round or bet in a list. */
export const HISTORY_ROW =
	"flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-card p-3 text-sm";

const ITEM = "h-9 aria-pressed:bg-brand aria-pressed:text-brand-foreground";

/** The viewer's own rounds, or every round of a table (`?show=refined`). */
export function TableHistory<T extends string>({
	children,
	first,
	isTable,
	names,
	tables,
	yours,
	yoursLabel,
}: {
	/** The rounds of a table. */
	children: (table: T) => ReactNode;
	/** The table a visitor sees first. */
	first: T;
	isTable: (value: unknown) => value is T;
	names: Readonly<Record<T, string>>;
	tables: readonly T[];
	yours: ReactNode;
	yoursLabel: string;
}) {
	const me = useMe();
	const signedIn = Boolean(me.data);
	const asked = useSearchParams().get("show");
	const fallback = signedIn ? null : first;
	/** Null for the viewer's own rounds. */
	const table = isTable(asked) ? asked : fallback;
	return (
		<div className="space-y-4">
			<ToggleGroup
				aria-label="Which rounds"
				className="flex-wrap"
				onValueChange={(value) => {
					const [next] = value as string[];
					if (next) {
						window.history.replaceState(null, "", `?show=${next}`);
					}
				}}
				value={[table ?? "yours"]}
				variant="outline"
			>
				{signedIn ? (
					<ToggleGroupItem className={ITEM} value="yours">
						{yoursLabel}
					</ToggleGroupItem>
				) : null}
				{tables.map((id) => (
					<ToggleGroupItem className={ITEM} key={id} value={id}>
						{names[id]}
					</ToggleGroupItem>
				))}
			</ToggleGroup>
			{table === null ? yours : children(table)}
		</div>
	);
}
