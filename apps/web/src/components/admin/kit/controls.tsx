"use client";

import { Input } from "@hype/ui/components/input";
import { ListReset } from "@hype/ui/components/list-reset";
import { cn } from "@hype/ui/lib/utils";
import { SearchIcon, XIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Num } from "@/components/core/num";

import { type SelectOption, SimpleSelect } from "../simple-select";
import { useResets } from "./filter-resets";

/** Search box with a clear button. The caller debounces. */
export function SearchField({
	value,
	onChange,
	placeholder,
	label = "Search",
	className,
}: {
	value: string;
	onChange: (value: string) => void;
	placeholder: string;
	label?: string;
	className?: string;
}) {
	return (
		<div className={cn("relative min-w-56 flex-1", className)}>
			<SearchIcon
				aria-hidden
				className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
			/>
			<Input
				aria-label={label}
				className="h-10 pr-9 pl-9 [&::-webkit-search-cancel-button]:hidden"
				onChange={(e) => onChange(e.target.value)}
				placeholder={placeholder}
				type="search"
				value={value}
			/>
			{value ? (
				<button
					aria-label="Clear search"
					className="absolute top-1/2 right-2 flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-tint-strong hover:text-foreground"
					onClick={() => onChange("")}
					type="button"
				>
					<XIcon aria-hidden className="size-3.5" />
				</button>
			) : null}
		</div>
	);
}

export interface FilterOption<T extends string> {
	/** Shown after the label when given (e.g. open requests). */
	count?: number;
	label: string;
	value: T;
}

/**
 * One-of-many filter as a row of chips (a radio group to assistive tech).
 * Scrolls sideways on a phone instead of wrapping into a tall block.
 */
export function FilterChips<T extends string>({
	label,
	value,
	onChange,
	options,
	className,
}: {
	label: string;
	value: T;
	onChange: (value: T) => void;
	options: readonly FilterOption<T>[];
	className?: string;
}) {
	return (
		<div
			aria-label={label}
			className={cn(
				"-mx-1 flex max-w-full gap-1 overflow-x-auto px-1 py-1 [scrollbar-width:none]",
				className
			)}
			role="radiogroup"
		>
			{options.map((o) => {
				const active = o.value === value;
				return (
					// biome-ignore lint/a11y/useSemanticElements: chips styled as buttons; a native radio cannot hold the count chip.
					<button
						aria-checked={active}
						className={cn(
							"flex h-9 shrink-0 items-center gap-2 rounded-full px-3.5 font-medium text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
							active
								? "bg-foreground text-background"
								: "bg-tint text-muted-foreground hover:bg-tint-strong hover:text-foreground"
						)}
						key={o.value}
						onClick={() => onChange(o.value)}
						role="radio"
						type="button"
					>
						{o.label}
						{o.count === undefined ? null : (
							<span
								className={cn(
									"rounded-full px-1.5 text-xs tabular-nums",
									active ? "bg-background/20" : "bg-tint-strong"
								)}
							>
								<Num value={o.count} />
							</span>
						)}
					</button>
				);
			})}
		</div>
	);
}

/** Reset, while the page's filters differ from their defaults (#1623). */
export function FilterReset() {
	const resets = useResets();
	return (
		<ListReset
			changed={resets.length > 0}
			onReset={() => {
				for (const reset of resets) {
					reset();
				}
			}}
		/>
	);
}

/** Filter row: search on the left, chips and buttons after it, and Reset. */
export function FilterBar({
	children,
	className,
}: {
	children: ReactNode;
	className?: string;
}) {
	return (
		<div
			className={cn("flex flex-wrap items-center gap-x-3 gap-y-2", className)}
		>
			{children}
			<FilterReset />
		</div>
	);
}

/**
 * "Sort: Newest first" as a select, the same on every staff list. Put it at
 * the right end of the `FilterBar`. Keep the value in the URL (`sort`), and
 * leave the default out of the address.
 */
export function SortSelect<T extends string>({
	value,
	onChange,
	options,
	label = "Sort",
}: {
	value: T;
	onChange: (value: T) => void;
	options: readonly SelectOption<T>[];
	label?: string;
}) {
	return (
		<div className="ml-auto flex shrink-0 items-center gap-2">
			<span aria-hidden className="text-muted-foreground text-sm">
				{label}
			</span>
			<SimpleSelect
				aria-label={label}
				onChange={onChange}
				options={options}
				value={value}
			/>
		</div>
	);
}
