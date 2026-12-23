"use client";

import {
	isPageKind,
	PAGE_KIND_LIST,
	PAGE_KINDS,
	PAGE_QUERY_MAX,
	type PageKind,
	type PageTarget,
} from "@hype/contracts/page-mentions";
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Input } from "@hype/ui/components/input";
import { ToggleGroup, ToggleGroupItem } from "@hype/ui/components/toggle-group";
import { useState } from "react";

import { PageButtons } from "@/components/core/mention-picker/page-row";
import { usePageSearch } from "@/components/core/mention-picker/use-page-search";

const NOTES = {
	error: "Couldn't search. Try again.",
	hint: "Type a name, or choose a kind",
	none: "Nothing found",
	searching: "Searching…",
};

const KINDS = [
	{ label: "All", value: "all" },
	...PAGE_KIND_LIST.map((kind) => ({
		label: PAGE_KINDS[kind].many,
		value: kind,
	})),
];

/**
 * The window of the "+" button (#1757): the pages the @ picker finds, by
 * name or by kind. On a phone it is a drawer, as every dialog is.
 */
export function PagePicker({
	onOpenChange,
	onPick,
	open,
}: {
	onOpenChange: (open: boolean) => void;
	onPick: (page: PageTarget) => void;
	open: boolean;
}) {
	const [query, setQuery] = useState("");
	const [kind, setKind] = useState<PageKind | "all">("all");
	const { groups, state } = usePageSearch(
		open ? query : null,
		kind === "all" ? undefined : kind
	);
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="gap-3 sm:max-w-md">
				<DialogHeader>
					<DialogTitle>Add a page</DialogTitle>
				</DialogHeader>
				<Input
					aria-label="Search pages"
					maxLength={PAGE_QUERY_MAX}
					onChange={(event) => setQuery(event.target.value)}
					placeholder="Search"
					type="search"
					value={query}
				/>
				<ToggleGroup
					aria-label="Kind"
					className="w-full flex-wrap"
					onValueChange={([next = "all"]) =>
						setKind(isPageKind(next) ? next : "all")
					}
					size="sm"
					value={[kind]}
					variant="outline"
				>
					{KINDS.map(({ label, value }) => (
						<ToggleGroupItem key={value} value={value}>
							{label}
						</ToggleGroupItem>
					))}
				</ToggleGroup>
				<div className="-mx-2 min-h-56 sm:h-80 sm:overflow-y-auto">
					{state === "found" ? (
						<PageButtons groups={groups} onPick={onPick} />
					) : (
						<p
							className="px-2 py-2.5 text-muted-foreground text-sm"
							role="status"
						>
							{NOTES[state]}
						</p>
					)}
				</div>
			</DialogContent>
		</Dialog>
	);
}
