import { Table, TableCell } from "@hype/ui/components/table";
import { cn } from "@hype/ui/lib/utils";
import type { ComponentProps } from "react";

/** Under this width of its own, a table has no room for its columns. */
const STACK = {
	"3xl": "@max-3xl:stack-rows",
	"5xl": "@max-5xl:stack-rows",
	xl: "@max-xl:stack-rows",
} as const;

export type StackWidth = keyof typeof STACK;

/**
 * A staff table that never runs off the side: where its columns do not fit,
 * each row is a block with the lead cell on top and the others under it, each
 * with its label. Pick the first width with room for all the columns.
 */
export function StackTable({
	className,
	stack,
	...props
}: ComponentProps<typeof Table> & { stack: StackWidth }) {
	return (
		<div className="@container">
			<Table className={cn(STACK[stack], className)} {...props} />
		</div>
	);
}

/**
 * A cell of a StackTable. `lead` is what the row is about; `label` names the
 * column where there is no heading, buttons go without one.
 */
export function StackCell({
	label,
	lead = false,
	...props
}: ComponentProps<typeof TableCell> & { label?: string; lead?: boolean }) {
	return (
		<TableCell data-label={label} data-lead={lead || undefined} {...props} />
	);
}
